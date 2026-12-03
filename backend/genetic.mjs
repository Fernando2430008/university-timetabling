import { DAYS, HOURS, SLOT_COUNT, isClassHour, slotDay } from './calendar.mjs';
import { HARD_RULES, TimetableError, auditSchedule, prepareTimetable } from './timetable.mjs';
import { placeTutorials } from './tutoring.mjs';

export const DEFAULT_OPTIONS = { seed: 2019, population: 44, generations: 320, mutation: 0.09 };

let classPeriods = 0;
const period = Array.from({ length: HOURS }, (_, hour) => isClassHour(hour) ? classPeriods++ : -1);

function dayWindowCost(mask) {
    if (mask === 0) return 0;
    const first = 31 - Math.clz32(mask & -mask);
    const last = 31 - Math.clz32(mask);
    return first + 2 * last + 2 * (last - first + 1);
}

function seedRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | state);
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
    const groupDays = model.preferEarlyHours ? new Uint32Array(model.groupIndexes.size * DAYS.length) : null;
    const days = new Uint16Array(model.courses.size * DAYS.length);
    const genes = Array(model.events.length).fill(null);
    for (const key of model.fixedTeachers) teachers[key] = 1;
    for (const key of model.fixedRooms) rooms[key] = 1;
    for (const key of model.fixedGroups) groups[key] = 1;
    if (groupDays) {
        for (const key of model.fixedGroups) groupDays[Math.floor(key / HOURS)] |= 1 << period[key % HOURS];
    }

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

    function timingChange({ groupKey, slot }) {
        if (!groupDays || groups[groupKey]) return 0;
        const hour = period[slot % HOURS];
        const mask = groupDays[Math.floor(groupKey / HOURS)];
        // Cada bloque dentro del intervalo de clases elimina un hueco.
        return hour + dayWindowCost(mask | (1 << hour)) - dayWindowCost(mask) - 2;
    }

    function preferenceCost(option) {
        const triples = softCost(option);
        return groupDays ? timingChange(option) + triples * 0.2 : triples;
    }

    const individual = { genes, hard: model.events.length, soft: 0, timing: 0, hardCost, softCost, timingChange, preferenceCost };
    for (const key of model.fixedTeachers) {
        if (key % SLOT_COUNT % HOURS >= 2 && teachers[key - 1] && teachers[key - 2]) individual.soft++;
    }
    individual.geneHard = index => {
        const option = genes[index];
        if (!option) return 1;
        const course = model.events[index];
        return Number(rooms[option.roomKey] > 1) + Number(groups[option.groupKey] > 1) +
            Number(teachers[option.teacherKey] > 1) + Number(days[option.dayKey] > course.dailyMax);
    };
    individual.geneSoft = index => {
        const option = genes[index];
        if (!option) return 0;
        const { slot, teacherKey } = option;
        const hour = slot % HOURS;
        let triples = 0;
        if (hour >= 2 && teachers[teacherKey - 2] && teachers[teacherKey - 1]) triples++;
        if (hour >= 1 && hour < HOURS - 1 && teachers[teacherKey - 1] && teachers[teacherKey + 1]) triples++;
        if (hour < HOURS - 2 && teachers[teacherKey + 1] && teachers[teacherKey + 2]) triples++;
        return triples;
    };
    individual.clone = () => {
        const copy = createIndividual(model);
        for (let i = 0; i < genes.length; i++) {
            if (genes[i]) copy.set(i, genes[i]);
        }
        return copy;
    };
    individual.set = (index, option) => {
        const old = genes[index];
        const course = model.events[index];
        if (old) {
            rooms[old.roomKey]--;
            groups[old.groupKey]--;
            if (groupDays && !groups[old.groupKey]) {
                groupDays[Math.floor(old.groupKey / HOURS)] &= ~(1 << period[old.slot % HOURS]);
                individual.timing -= timingChange(old);
            }
            teachers[old.teacherKey]--;
            days[old.dayKey]--;
            individual.hard += 1 - hardCost(course, old);
            individual.soft -= softCost(old);
        }
        if (option) {
            individual.hard += hardCost(course, option) - 1;
            individual.soft += softCost(option);
            if (groupDays && !groups[option.groupKey]) {
                individual.timing += timingChange(option);
                groupDays[Math.floor(option.groupKey / HOURS)] |= 1 << period[option.slot % HOURS];
            }
            rooms[option.roomKey]++;
            groups[option.groupKey]++;
            teachers[option.teacherKey]++;
            days[option.dayKey]++;
        }
        genes[index] = option;
    };
    individual.counts = { rooms, groups, teachers, days };
    return individual;
}

const compare = (a, b) => a.hard - b.hard || a.timing - b.timing || a.soft - b.soft;

function buildExhaustedDiagnostics(model, best, audit) {
    const ruleSummaries = Object.entries(audit.hard)
        .filter(([, count]) => count > 0)
        .map(([rule, count]) => `${HARD_RULES[rule]}: ${count} conflicto(s)`);
    const affectedGroups = new Map();
    const affectedTeachers = new Map();
    const affectedCourses = new Map();

    for (let i = 0; i < model.events.length; i++) {
        if (best.geneHard(i) === 0) continue;
        const course = model.events[i];
        const groupName = model.groupNames?.get(course.group_id) ?? String(course.group_id);
        const teacherName = model.teachers.get(course.teacher_id)?.name ?? 'Docente';
        affectedGroups.set(groupName, (affectedGroups.get(groupName) ?? 0) + 1);
        affectedTeachers.set(teacherName, (affectedTeachers.get(teacherName) ?? 0) + 1);
        affectedCourses.set(`${course.name} (${groupName})`, (affectedCourses.get(`${course.name} (${groupName})`) ?? 0) + 1);
    }

    const diagnostics = [{
        category: 'search_exhausted',
        title: `Quedaron ${audit.hardTotal} conflicto(s) sin resolver`,
        summary: `El mejor horario encontrado acomodó ${audit.scheduled} sesiones, pero mantuvo ${audit.hardTotal} infracción(es) dura(s) tras completar las generaciones configuradas.`,
        items: [
            ...ruleSummaries,
            ...(affectedCourses.size ? [`Materias con conflicto: ${[...affectedCourses.keys()].slice(0, 6).join(', ')}`] : []),
            ...(affectedTeachers.size ? [`Docentes implicados: ${[...affectedTeachers.keys()].slice(0, 6).join(', ')}`] : []),
        ],
        suggestion: 'Prueba aumentar las generaciones o la población en Evolución, cambiar la semilla, o ampliar la disponibilidad de los docentes implicados en Datos.',
        actionRoute: '/evolution',
    }];

    const details = [
        ...ruleSummaries,
        ...(affectedGroups.size ? [`Grupos con conflicto: ${[...affectedGroups.keys()].join(', ')}`] : []),
        ...(affectedTeachers.size ? [`Docentes implicados: ${[...affectedTeachers.keys()].join(', ')}`] : []),
    ];
    return { details, diagnostics };
}

export function solveTimetable(input, onProgress = () => {}, initialSchedule = []) {
    const startedAt = performance.now();
    const model = prepareTimetable(input);
    const options = readOptions(input.options);
    const random = seedRandom(options.seed);
    const events = model.events;
    const regularCourses = [...model.courses.values()].filter(course => course.tutoring !== true);
    const history = [];
    function solved(regularSchedule) {
        const { schedule, pendingTutorials } = placeTutorials(model, regularSchedule);
        schedule.sort((a, b) => a.room_id - b.room_id || a.start_slot - b.start_slot);
        const audit = auditSchedule(model, schedule);
        return { status: 'solved', history, options, elapsedMs: Math.round(performance.now() - startedAt),
            audit, schedule, fixed: model.fixed, pendingTutorials };
    }
    if (!events.length) return solved([]);
    const pick = list => list[Math.floor(random() * list.length)];
    const indexes = events.map((_, index) => index);
    const difficulty = events.map(course => course.optionKeys.size / course.weekly_sessions);

    const eventsByGroup = new Map();
    const eventsByTeacher = new Map();
    const eventsByCourse = new Map();
    events.forEach((course, index) => {
        if (!eventsByGroup.has(course.group_id)) eventsByGroup.set(course.group_id, []);
        eventsByGroup.get(course.group_id).push(index);
        if (!eventsByTeacher.has(course.teacher_id)) eventsByTeacher.set(course.teacher_id, []);
        eventsByTeacher.get(course.teacher_id).push(index);
        if (!eventsByCourse.has(course.id)) eventsByCourse.set(course.id, []);
        eventsByCourse.get(course.id).push(index);
    });

    function ranked(indexesToFill) {
        return indexesToFill.map(index => ({ index, priority: difficulty[index] * (0.8 + random() * 0.4) }))
            .sort((a, b) => a.priority - b.priority);
    }

    function shuffle(list) {
        const copy = [...list];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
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
                const score = individual.preferenceCost(option) * softBias + random();
                if (hard < bestHard || score < bestScore) {
                    best = option;
                    bestHard = hard;
                    bestScore = score;
                }
            }
            individual.set(index, best);
        }
    }

    function findBlockers(individual, index, course, option) {
        const blockers = [];
        const seen = new Set([index]);
        const { rooms, groups, teachers, days } = individual.counts;
        const { genes } = individual;
        if (rooms[option.roomKey] > 0 || groups[option.groupKey] > 0) {
            for (const j of eventsByGroup.get(course.group_id)) {
                if (seen.has(j) || !genes[j]) continue;
                if (genes[j].roomKey === option.roomKey || genes[j].groupKey === option.groupKey) {
                    seen.add(j);
                    blockers.push(j);
                }
            }
        }
        if (teachers[option.teacherKey] > 0) {
            for (const j of eventsByTeacher.get(course.teacher_id)) {
                if (seen.has(j) || !genes[j]) continue;
                if (genes[j].teacherKey === option.teacherKey) {
                    seen.add(j);
                    blockers.push(j);
                }
            }
        }
        if (days[option.dayKey] >= course.dailyMax) {
            for (const j of eventsByCourse.get(course.id)) {
                if (seen.has(j) || !genes[j]) continue;
                if (genes[j].dayKey === option.dayKey) {
                    seen.add(j);
                    blockers.push(j);
                }
            }
        }
        return blockers;
    }

    function bestFreeOption(individual, course) {
        let best = null;
        let bestScore = Infinity;
        for (const option of course.options) {
            if (individual.hardCost(course, option) !== 0) continue;
            const score = individual.preferenceCost(option) + random() * 0.25;
            if (score < bestScore) {
                best = option;
                bestScore = score;
            }
        }
        return best;
    }

    function repairConflicts(individual, maxDepth = 1) {
        for (let pass = 0; pass < 2 && individual.hard > 0; pass++) {
            const conflicting = [];
            for (let i = 0; i < events.length; i++) {
                if (individual.geneHard(i) > 0) conflicting.push(i);
            }
            if (!conflicting.length) break;
            let improved = false;
            for (const index of shuffle(conflicting)) {
                if (individual.geneHard(index) === 0) continue;
                const course = events[index];
                const old = individual.genes[index];
                const targetHard = individual.hard;
                individual.set(index, null);

                const direct = bestFreeOption(individual, course);
                if (direct) {
                    individual.set(index, direct);
                    improved = true;
                    continue;
                }

                let repaired = false;
                const opts = course.options;
                const start = Math.floor(random() * opts.length);
                for (let step = 0; step < opts.length && !repaired; step++) {
                    const option = opts[(start + step) % opts.length];
                    if (individual.hardCost(course, option) !== 1) continue;
                    const blockers = findBlockers(individual, index, course, option);
                    for (const j of blockers) {
                        const oldJ = individual.genes[j];
                        const courseJ = events[j];
                        individual.set(j, null);
                        if (individual.hardCost(course, option) === 0) {
                            individual.set(index, option);
                            const freeJ = bestFreeOption(individual, courseJ);
                            if (freeJ) {
                                individual.set(j, freeJ);
                                repaired = true;
                                improved = true;
                                break;
                            }
                            if (maxDepth >= 2) {
                                const optsJ = courseJ.options;
                                const startJ = Math.floor(random() * optsJ.length);
                                for (let stepJ = 0; stepJ < optsJ.length && !repaired; stepJ++) {
                                    const optJ = optsJ[(startJ + stepJ) % optsJ.length];
                                    if (individual.hardCost(courseJ, optJ) !== 1) continue;
                                    const blockersK = findBlockers(individual, j, courseJ, optJ);
                                    for (const k of blockersK) {
                                        if (k === index) continue;
                                        const oldK = individual.genes[k];
                                        const courseK = events[k];
                                        individual.set(k, null);
                                        if (individual.hardCost(courseJ, optJ) === 0) {
                                            individual.set(j, optJ);
                                            const freeK = bestFreeOption(individual, courseK);
                                            if (freeK) {
                                                individual.set(k, freeK);
                                                repaired = true;
                                                improved = true;
                                                break;
                                            }
                                            individual.set(j, null);
                                        }
                                        individual.set(k, oldK);
                                    }
                                }
                            }
                            if (!repaired) individual.set(index, null);
                        }
                        if (!repaired) individual.set(j, oldJ);
                    }
                }

                if (!repaired) {
                    let alt = old;
                    let altHard = Infinity;
                    let altSoft = Infinity;
                    for (const option of opts) {
                        const h = individual.hardCost(course, option);
                        const s = individual.preferenceCost(option) + random() * 0.25;
                        if (h < altHard || (h === altHard && s < altSoft)) {
                            alt = option;
                            altHard = h;
                            altSoft = s;
                        }
                    }
                    individual.set(index, alt);
                    if (individual.hard < targetHard) improved = true;
                }
            }
            if (!improved) break;
        }
    }

    function polishSoft(individual, limit = 16) {
        const early = model.preferEarlyHours;
        if (individual.hard !== 0 || (!early && individual.soft === 0)) return;
        const candidates = [];
        for (let i = 0; i < events.length; i++) {
            if (early || individual.geneSoft(i) > 0) candidates.push(i);
        }
        for (const index of shuffle(candidates).slice(0, limit)) {
            if (!early && individual.geneSoft(index) === 0) continue;
            const course = events[index];
            const old = individual.genes[index];
            const prevSoft = individual.soft;
            individual.set(index, null);
            let best = old;
            let bestTiming = individual.timingChange(old);
            let bestSoft = prevSoft - individual.soft;
            for (const option of course.options) {
                if (individual.hardCost(course, option) !== 0) continue;
                const timing = individual.timingChange(option);
                const sc = individual.softCost(option);
                if (timing < bestTiming || (timing === bestTiming && sc < bestSoft)) {
                    best = option;
                    bestTiming = timing;
                    bestSoft = sc;
                }
            }
            individual.set(index, best);
        }
    }

    function disrupt(source) {
        const child = source.clone();
        const removed = new Set();
        for (let i = 0; i < events.length; i++) {
            if (child.geneHard(i) > 0) {
                for (const j of eventsByGroup.get(events[i].group_id)) removed.add(j);
                for (const j of eventsByTeacher.get(events[i].teacher_id)) removed.add(j);
            } else if (random() < Math.max(0.15, options.mutation * 2)) {
                removed.add(i);
            }
        }
        const list = [...removed];
        for (const index of list) child.set(index, null);
        fill(child, list, 0.4 + random() * 0.6);
        repairConflicts(child, 2);
        return child;
    }

    function breed(first, second, mutationRate) {
        const child = createIndividual(model);
        const fromFirst = [];
        for (const course of regularCourses) fromFirst[course.index] = random() < 0.5;
        const removed = [];
        for (const { index } of ranked(indexes)) {
            const event = events[index];
            const inherited = (fromFirst[event.index] ? first : second).genes[index];
            if (random() < mutationRate || !inherited || child.hardCost(event, inherited)) {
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
        if (child.hard > 0 && child.hard <= 16) {
            repairConflicts(child, child.hard <= 6 ? 2 : 1);
        } else if (child.hard === 0 && (model.preferEarlyHours || child.soft > 0) && random() < 0.35) {
            polishSoft(child);
        }
        return child;
    }

    let population = Array.from({ length: options.population }, (_, index) => {
        const individual = createIndividual(model);
        fill(individual, indexes, index % 3 === 0 ? 0.15 : 0.8);
        if (individual.hard > 0 && individual.hard <= 16 && index < 8) {
            repairConflicts(individual, 1);
        }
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
            if (missing.length) {
                fill(known, missing, 0.8);
                if (known.hard > 0) repairConflicts(known, 2);
            }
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

    let bestHardSeen = population[0].hard;
    let stagnant = 0;

    record(0);
    for (let generation = 1; generation <= options.generations; generation++) {
        const next = population.slice(0, 2);
        const elevatedMutation = stagnant >= 10 && bestHardSeen > 0
            ? Math.min(0.35, options.mutation * 2.2)
            : options.mutation;

        if (bestHardSeen > 0 && stagnant > 0 && stagnant % 14 === 0 && options.population >= 6) {
            next.push(disrupt(population[0]));
            if (options.population >= 10) {
                const fresh = createIndividual(model);
                fill(fresh, indexes, 0.25 + random() * 0.7);
                if (fresh.hard > 0 && fresh.hard <= 16) repairConflicts(fresh, 1);
                next.push(fresh);
            }
        }

        while (next.length < options.population) {
            const first = select();
            let second = select();
            if (second === first && population.length > 2) second = select();
            const mut = next.length % 4 === 0 ? elevatedMutation : options.mutation;
            next.push(breed(first, second, mut));
        }
        population = next.sort(compare);
        if (population[0].hard === 0 && (model.preferEarlyHours || population[0].soft > 0)) {
            polishSoft(population[0], 24);
            population.sort(compare);
        }
        if (population[0].hard < bestHardSeen) {
            bestHardSeen = population[0].hard;
            stagnant = 0;
        } else {
            stagnant++;
        }
        record(generation);
    }

    const best = population[0];
    const schedule = best.genes.flatMap((option, index) => option
        ? [{ course_id: events[index].id, room_id: option.room, start_slot: option.slot }]
        : []);
    const audit = auditSchedule(model, schedule);
    const metrics = { history, options, elapsedMs: Math.round(performance.now() - startedAt), audit };
    if (audit.hardTotal !== 0) {
        const { details, diagnostics } = buildExhaustedDiagnostics(model, best, audit);
        return {
            ...metrics,
            status: 'search_exhausted',
            error: 'No se encontró un horario completamente libre de conflictos dentro del límite actual.',
            details,
            diagnostics,
        };
    }
    return solved(schedule);
}
