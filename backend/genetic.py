"""Motor evolutivo del horario. Entrada JSON y progreso por líneas JSON en stdout."""
import json
import random
import sys
from collections import defaultdict
from copy import copy
from typing import NamedTuple

from deap import base, creator, tools


creator.create("ScheduleFitness", base.Fitness, weights=(-1.0, -1.0, -1.0))


class Choice(NamedTuple):
    index: int
    room: int
    group: int
    teacher: int
    day: int
    group_day: int
    bit: int


def window_cost(mask):
    if not mask:
        return 0
    first = (mask & -mask).bit_length() - 1
    last = mask.bit_length() - 1
    return first + 2 * last + 2 * (last - first + 1)


class Problem:
    def __init__(self, data):
        self.early = data["preferEarlyHours"]
        self.hours = len(data["classHours"])
        periods = [sum(data["classHours"][:h]) for h in range(self.hours)]
        self.events = []
        self.blocks = []
        self.limits = []
        self.difficulty = []
        self.seed = {}
        self.related = defaultdict(list)
        self.owners = []
        known = defaultdict(list)
        for entry in data["initialSchedule"]:
            known[entry["course_id"]].append((entry["start_slot"], entry["room_id"]))

        for course in data["courses"]:
            choices = []
            by_assignment = {}
            for i, (slot, room_id, room, group, teacher, day) in enumerate(course["choices"]):
                # Two empty cells between days keep teacher streaks within one day.
                key = teacher + 2 * (teacher // self.hours + 1)
                option = Choice(i, room, group, key, day, group // self.hours, 1 << periods[slot % self.hours])
                choices.append(option)
                by_assignment[slot, room_id] = option

            start = len(self.events)
            block = range(start, start + course["sessions"])
            self.blocks.append(block)
            self.owners.extend([(course["group"], course["teacher"])] * len(block))
            for i in block:
                self.events.append(choices)
                self.limits.append(course["dailyMax"])
                self.difficulty.append(len(choices) / len(block))
            for option in choices:
                for resource in (("room", option.room), ("group", option.group),
                                 ("teacher", option.teacher), ("day", option.day)):
                    # A course may have several choices for the same resource.
                    if not self.related[resource] or self.related[resource][-1] != block:
                        self.related[resource].append(block)
            self.seed[block] = [by_assignment[a] for a in known[course["id"]] if a in by_assignment]

        choices = [option for block in self.blocks for option in self.events[block.start]]
        # Fixed rooms and groups are already excluded from every course's choices.
        self.rooms = [0] * (1 + max(o.room for o in choices))
        self.groups = [0] * (1 + max(o.group for o in choices))
        self.days = [0] * (1 + max(o.day for o in choices))
        fixed = [k + 2 * (k // self.hours + 1) for k in data["fixedTeachers"]]
        self.teachers = [0] * (3 + max(max(o.teacher for o in choices), max(fixed, default=0)))
        for k in fixed:
            self.teachers[k] = 1
        self.fixed_soft = sum(bool(self.teachers[k-1] and self.teachers[k-2]) for k in fixed)
        self.masks = [0] * (1 + max(max(o.group_day for o in choices),
                                     max(data["fixedGroups"], default=0) // self.hours))
        for key in data["fixedGroups"]:
            self.masks[key // self.hours] |= 1 << periods[key % self.hours]
        self.windows = [window_cost(m) for m in range(1 << sum(data["classHours"]))]

    def ranked(self, indexes):
        return sorted(indexes, key=lambda i: self.difficulty[i] * random.uniform(0.8, 1.2))


class Individual:
    def __init__(self, problem):
        self.problem = problem
        self.genes = [None] * len(problem.events)
        self.rooms = problem.rooms.copy()
        self.groups = problem.groups.copy()
        self.teachers = problem.teachers.copy()
        self.days = problem.days.copy()
        self.masks = problem.masks.copy()
        self.hard = len(self.genes)
        self.soft = problem.fixed_soft
        self.timing = 0
        self.fitness = creator.ScheduleFitness()

    def clone(self):
        child = copy(self)
        for name in ("genes", "rooms", "groups", "teachers", "days", "masks"):
            setattr(child, name, getattr(self, name).copy())
        child.fitness = creator.ScheduleFitness()
        return child

    def conflicts(self, i, o, occupied=0):
        return ((self.rooms[o.room] > occupied) + (self.groups[o.group] > occupied)
                + (self.teachers[o.teacher] > occupied)
                + (self.days[o.day] >= self.problem.limits[i] + occupied))

    def triples(self, o):
        k, teachers = o.teacher, self.teachers
        return (bool(teachers[k-2] and teachers[k-1]) + bool(teachers[k-1] and teachers[k+1])
                + bool(teachers[k+1] and teachers[k+2]))

    def timing_delta(self, o):
        mask = self.masks[o.group_day]
        costs = self.problem.windows
        return o.bit.bit_length() - 1 + costs[mask | o.bit] - costs[mask] - 2

    def change(self, i, o, delta):
        # Score insertions before incrementing counts, removals after decrementing.
        if delta < 0:
            self.rooms[o.room] -= 1
            self.groups[o.group] -= 1
            self.teachers[o.teacher] -= 1
            self.days[o.day] -= 1
            if self.problem.early and not self.groups[o.group]:
                self.masks[o.group_day] &= ~o.bit
        self.hard += delta * (self.conflicts(i, o) - 1)
        if not self.teachers[o.teacher]:
            self.soft += delta * self.triples(o)
        if self.problem.early and not self.groups[o.group]:
            self.timing += delta * self.timing_delta(o)
        if delta > 0:
            self.rooms[o.room] += 1
            self.groups[o.group] += 1
            self.teachers[o.teacher] += 1
            self.days[o.day] += 1
            if self.problem.early:
                self.masks[o.group_day] |= o.bit

    def set(self, i, option):
        old = self.genes[i]
        if old is not None:
            self.change(i, old, -1)
        if option is not None:
            self.change(i, option, 1)
        self.genes[i] = option

    def best_option(self, i, bias, free_only=False):
        best, best_cost, best_score = None, 0 if free_only else 5, float("inf")
        for o in self.problem.events[i]:
            cost = self.conflicts(i, o)
            if cost > best_cost:
                continue
            preference = 0 if self.teachers[o.teacher] else self.triples(o)
            if self.problem.early:
                timing = 0 if self.groups[o.group] else self.timing_delta(o)
                preference = timing + 0.2 * preference
            score = preference * bias + random.random()
            if cost < best_cost or score < best_score:
                best, best_cost, best_score = o, cost, score
        return best

    def fill(self, missing, bias):
        for i in self.problem.ranked(missing):
            self.set(i, self.best_option(i, bias))

    def blockers(self, i, o):
        blocking = set()
        for name, counts, limit in (("room", self.rooms, 1), ("group", self.groups, 1),
                                    ("teacher", self.teachers, 1), ("day", self.days, self.problem.limits[i])):
            key = getattr(o, name)
            if counts[key] >= limit:
                for block in self.problem.related[name, key]:
                    blocking.update(j for j in block if self.genes[j] and getattr(self.genes[j], name) == key)
        return blocking

    def relocate(self, i, depth, protected):
        direct = self.best_option(i, 4, free_only=True)
        if direct:
            self.set(i, direct)
            return True
        if depth:
            options = self.problem.events[i]
            for o in random.sample(options, len(options)):
                blocking = self.blockers(i, o)
                for j in sorted(blocking - protected):
                    old = self.genes[j]
                    self.set(j, None)
                    if not self.conflicts(i, o):
                        self.set(i, o)
                        if self.relocate(j, depth - 1, protected | {i}):
                            return True
                        self.set(i, None)
                    self.set(j, old)
        return False

    def repair(self, depth):
        for _ in range(2):
            previous = self.hard
            conflicts = [i for i, o in enumerate(self.genes) if self.conflicts(i, o, 1)]
            random.shuffle(conflicts)
            for i in conflicts:
                if self.conflicts(i, self.genes[i], 1):
                    self.set(i, None)
                    if not self.relocate(i, depth, set()):
                        self.set(i, self.best_option(i, 4))
            if self.hard == 0 or self.hard >= previous:
                break

    def polish(self, count):
        candidates = [i for i, o in enumerate(self.genes) if self.problem.early or self.triples(o)]
        for i in random.sample(candidates, min(count, len(candidates))):
            old = self.genes[i]
            self.set(i, None)
            best = old
            def score(o):
                return (self.timing_delta(o) if self.problem.early else 0, self.triples(o))
            best_score = score(old)
            for o in self.problem.events[i]:
                if not self.conflicts(i, o) and (new_score := score(o)) < best_score:
                    best, best_score = o, new_score
            self.set(i, best)


def evolve(data, progress):
    config = data["options"]
    random.seed(config["seed"])  # DEAP tournament selection uses this process-local RNG.
    problem = Problem(data)
    indexes = range(len(problem.events))
    toolbox = base.Toolbox()

    def initial(index, seeded=False):
        ind = Individual(problem)
        if seeded:
            for block, options in problem.seed.items():
                available = iter(reversed(options))
                for i in block:
                    for option in available:
                        if not ind.conflicts(i, option):
                            ind.set(i, option)
                            break
        ind.fill((i for i in indexes if ind.genes[i] is None), 0.15 if index % 3 == 0 else 0.8)
        if 0 < ind.hard <= 16 and (index < 8 or seeded):
            ind.repair(2 if seeded else 1)
        return ind

    def mate(first, second):
        child = first.clone()
        missing = set()
        for block in problem.blocks:
            if random.random() < 0.5:
                for i in block:
                    if child.genes[i] != second.genes[i]:
                        child.set(i, None)
                        missing.add(i)
        for i in problem.ranked(missing):
            if not child.conflicts(i, second.genes[i]):
                child.set(i, second.genes[i])
        return child

    def mutate(child, rate):
        missing = []
        for i in indexes:
            if child.genes[i] is None or random.random() < rate:
                child.set(i, None)
                missing.append(i)
        if not missing:
            i = random.choice(indexes)
            child.set(i, None)
            missing.append(i)
        child.fill(missing, 0.8 + random.random())
        if 0 < child.hard <= 16:
            child.repair(2 if child.hard <= 6 else 1)
        elif not child.hard and (problem.early or child.soft) and random.random() < 0.35:
            child.polish(16)
        return child,

    def disrupt(parent):
        child = parent.clone()
        groups, teachers = set(), set()
        for i, option in enumerate(child.genes):
            if child.conflicts(i, option, 1):
                group, teacher = problem.owners[i]
                groups.add(group)
                teachers.add(teacher)
        missing = [i for i, (group, teacher) in enumerate(problem.owners)
                   if group in groups or teacher in teachers or random.random() < max(0.15, 2 * config["mutation"])]
        for i in missing:
            child.set(i, None)
        child.fill(missing, random.uniform(0.4, 1.0))
        if child.hard:
            child.repair(2)
        return child

    toolbox.register("individual", initial)
    toolbox.register("select", tools.selTournament, tournsize=3)
    toolbox.register("elite", tools.selBest)
    toolbox.register("mate", mate)
    toolbox.register("mutate", mutate)
    toolbox.register("evaluate", lambda ind: (ind.hard, ind.timing, ind.soft))

    size = config["population"]
    population = [toolbox.individual(i, seeded=i == size - 1 and any(problem.seed.values())) for i in range(size)]
    stagnant = 0
    previous = float("inf")
    for generation in range(config["generations"] + 1):
        for ind in population:
            ind.fitness.values = toolbox.evaluate(ind)
        best, = toolbox.elite(population, 1)
        if generation and not best.hard and (problem.early or best.soft):
            best.polish(24)
            best.fitness.values = toolbox.evaluate(best)
        feasible = [ind for ind in population if ind.hard == 0]
        progress(dict(generation=generation, hard=best.hard, soft=best.soft, feasible=len(feasible),
                      averageHard=sum(ind.hard for ind in population) / size,
                      averageSoft=sum(ind.soft for ind in feasible) / len(feasible) if feasible else None))
        if generation == config["generations"]:
            break
        stagnant = 0 if best.hard < previous else stagnant + 1
        previous = best.hard
        children = toolbox.elite(population, 2)
        if best.hard and stagnant and stagnant % 14 == 0 and size >= 6:
            children.append(disrupt(best))
            if size >= 10:
                children.append(toolbox.individual(0))
        while len(children) < size:
            a, b = toolbox.select(population, 2)
            rate = config["mutation"]
            if best.hard and stagnant >= 10 and len(children) % 4 == 0:
                rate = min(0.35, rate * 2.2)
            child, = toolbox.mutate(toolbox.mate(a, b), rate)
            children.append(child)
        population = children
    return dict(type="result", genes=[o.index for o in best.genes],
                conflicts=[i for i, o in enumerate(best.genes) if best.conflicts(i, o, 1)])


def emit(message):
    print(json.dumps(message, separators=(",", ":")), flush=True)


if __name__ == "__main__":
    emit(evolve(json.load(sys.stdin.buffer), lambda entry: emit(dict(type="progress", entry=entry))))
