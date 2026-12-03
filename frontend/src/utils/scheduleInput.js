import { personalInstance, referenceInstance } from './instances.js';
import { newAvailabilityInstance } from './newAvailability.js';
import { withGroupActivities } from './groupActivities.js';
import { storage } from './storage.js';

export function buildScheduleInput(mode, terms, groupCounts, activities) {
    const raw = mode === 'reference' ? referenceInstance(terms, groupCounts)
        : mode === 'nueva' ? newAvailabilityInstance(terms, groupCounts)
        : personalInstance({}, storage.getTeachers(), storage.getCourses(), storage.getConstraints(), terms, groupCounts);
    return withGroupActivities(raw, activities, mode === 'reference');
}
