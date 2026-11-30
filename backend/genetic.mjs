import { DAYS, HOURS, SLOT_COUNT } from './calendar.mjs';
import { TimetableError, auditSchedule, prepareTimetable } from './timetable.mjs';

export const DEFAULT_OPTIONS = { seed: 2019, population: 44, generations: 320, mutation: 0.09 };

function seedRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function readOptions(options) {
    const values = { ...DEFAULT_OPTIONS, ...options };
    const { seed, population, generations, mutation } = values;
    if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
        !Number.isInteger(population) || population < 4 || population > 96 ||
        !Number.isInteger(generations) || generations < 1 || generations > 500 ||
        !Number.isFinite(mutation) || mutation < 0.005 || mutation > 0.5) {
        throw new TimetableError('invalid_input', 'Revisa los parámetros de la búsqueda genética.');
    }
    return { seed, population, generations, mutation };
}

function createIndividual(model) {
    const teachers = new Uint16Array(model.teachers.size * SLOT_COUNT);
    const rooms = new Uint16Array(model.rooms.size * SLOT_COUNT);
    const groups = new Uint16Array(model.groupIndexes.size * SLOT_COUNT);
    const days = new Uint16Array(model.courses.size * DAYS.length);
    const genes = Array(model.events.length).fill(null);
    for (const key of model.fixedTeachers) teachers[key] = 1;
    for (const key of model.fixedRooms) rooms[key] = 1;
    for (const key of model.fixedGroups) groups[key] = 1;

    function hardCost(course, option) {
        return Number(rooms[option.roomKey] > 0) + Number(groups[option.groupKey] > 0) +
            Number(teachers[option.teacherKey] > 0) + Number(days[option.dayKey] >= course.dailyMax);
    }

    function softCost({ slot, teacherKey }) {
        if (teachers[teacherKey]) return 0;
        const hour = slot % HOURS;
        let triples = 0;
        if (hour >= 2 && teachers[teacherKey - 2] && teachers[teacherKey - 1]) triples++;
        if (hour >= 1 && hour < HOURS - 1 && teachers[teacherKey - 1] && teachers[teacherKey + 1]) triples++;
        if (hour < HOURS - 2 && teachers[teacherKey + 1] && teachers[teacherKey + 2]) triples++;
        return triples;
    }

    const individual = { genes, hard: model.events.length, soft: 0, hardCost, softCost };
    for (const key of model.fixedTeachers) {
        if (key % SLOT_COUNT % HOURS >= 2 && teachers[key - 1] && teachers[key - 2]) individual.soft++;
    }
    individual.set = (index, option) => {
        const old = genes[index];
        const course = model.events[index];
        if (old) {
            rooms[old.roomKey]--;
            groups[old.groupKey]--;
            teachers[old.teacherKey]--;
            days[old.dayKey]--;
            individual.hard += 1 - hardCost(course, old);
            individual.soft -= softCost(old);
        }
        if (option) {
            individual.hard += hardCost(course, option) - 1;
            individual.soft += softCost(option);
            rooms[option.roomKey]++;
            groups[option.groupKey]++;
            teachers[option.teacherKey]++;
            days[option.dayKey]++;
        }
        genes[index] = option;
    };
    return individual;
}

const compare = (a, b) => a.hard - b.hard || a.soft - b.soft;

export function solveTimetable(input, onProgress = () => {}, initialSchedule = []) {
    const startedAt = performance.now();
    const model = prepareTimetable(input);
    const options = readOptions(input.options);
    const random = seedRandom(options.seed);
    const events = model.events;
    const history = [];
    const pick = list => list[Math.floor(random() * list.length)];
    const indexes = events.map((_, index) => index);
    const difficulty = events.map(course => course.optionKeys.size / course.weekly_sessions);

    function ranked(indexesToFill) {
        return indexesToFill.map(index => ({ index, priority: difficulty[index] * (0.8 + random() * 0.4) }))
            .sort((a, b) => a.priority - b.priority);
    }

    function fill(individual, indexesToFill, softBias) {
        for (const { index } of ranked(indexesToFill)) {
            const course = events[index];
            let best;
            let bestHard = Infinity;
            let bestScore = Infinity;
            for (const option of course.options) {
                const hard = individual.hardCost(course, option);
                if (hard > bestHard) continue;
                const score = individual.softCost(option) * softBias + random();
                if (hard < bestHard || score < bestScore) {
                    best = option;
                    bestHard = hard;
                    bestScore = score;
                }
            }
            individual.set(index, best);
        }
    }

    function breed(first, second) {
        const child = createIndividual(model);
        const fromFirst = Array.from(model.courses.values(), () => random() < 0.5);
        const removed = [];
        for (const { index } of ranked(indexes)) {
            const event = events[index];
            const inherited = (fromFirst[event.index] ? first : second).genes[index];
            if (random() < options.mutation || !inherited || child.hardCost(event, inherited)) {
                removed.push(index);
            } else {
                child.set(index, inherited);
            }
        }
        if (!removed.length) {
            const index = pick(indexes);
            child.set(index, null);
            removed.push(index);
        }
        fill(child, removed, 0.8 + random());
        return child;
    }

    let population = Array.from({ length: options.population }, (_, index) => {
        const individual = createIndividual(model);
        fill(individual, indexes, index % 3 === 0 ? 0.15 : 0.8);
        return individual;
    });
    if (initialSchedule.length) {
        const known = createIndividual(model);
        const byCourse = new Map();
        for (const assignment of initialSchedule) {
            if (!byCourse.has(assignment.course_id)) byCourse.set(assignment.course_id, []);
            byCourse.get(assignment.course_id).push(assignment);
        }
        const missing = [];
        events.forEach((course, index) => {
            const candidates = byCourse.get(course.id);
            while (candidates?.length) {
                const assignment = candidates.pop();
                const option = course.options.find(option => option.slot === assignment.start_slot && option.room === assignment.room_id);
                if (option && known.hardCost(course, option) === 0) {
                    known.set(index, option);
                    return;
                }
            }
            missing.push(index);
        });
        if (missing.length < events.length) {
            if (missing.length) fill(known, missing, 0.8);
            population[population.length - 1] = known;
        }
    }
    population.sort(compare);

    function record(generation) {
        const best = population[0];
        const feasible = population.filter(candidate => candidate.hard === 0);
        const entry = {
            generation,
            hard: best.hard,
            soft: best.soft,
            feasible: feasible.length,
            averageHard: population.reduce((sum, candidate) => sum + candidate.hard, 0) / population.length,
            averageSoft: feasible.length
                ? feasible.reduce((sum, candidate) => sum + candidate.soft, 0) / feasible.length
                : null,
        };
        history.push(entry);
        onProgress(entry);
    }

    function select() {
        return [pick(population), pick(population), pick(population)].sort(compare)[0];
    }

    record(0);
    for (let generation = 1; generation <= options.generations; generation++) {
        const next = population.slice(0, 2);
        while (next.length < options.population) {
            const first = select();
            const second = random() < 0.2 ? first : select();
            next.push(breed(first, second));
        }
        population = next.sort(compare);
        record(generation);
    }

    const best = population[0];
    const schedule = best.genes.flatMap((option, index) => option
        ? [{ course_id: events[index].id, room_id: option.room, start_slot: option.slot }]
        : []);
    const audit = auditSchedule(model, schedule);
    const metrics = { history, options, elapsedMs: Math.round(performance.now() - startedAt), audit };
    if (audit.hardTotal !== 0) {
        return { ...metrics, status: 'search_exhausted', error: 'La búsqueda terminó sin un horario válido. Prueba más generaciones, una población mayor u otra semilla.' };
    }
    schedule.sort((a, b) => a.room_id - b.room_id || a.start_slot - b.start_slot);
    return { ...metrics, status: 'solved', schedule, fixed: model.fixed };
}
