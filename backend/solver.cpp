#include <iostream>
#include <vector>
#include <string>
#include <map>
#include <fstream>
#include <sstream>
#include <algorithm>

using namespace std;

// --- Data Structures ---

struct Teacher {
    int id;
    string name;
    // Add constraints here (e.g., unavailable slots)
    vector<int> unavailable_slots; 
};

struct Room {
    int id;
    string name;
    int capacity;
};

struct Course {
    int id;
    string name;
    int teacher_id;
    int students;
    int duration; // in slots
};

struct Assignment {
    int course_id;
    int room_id;
    int start_slot;
};

// Global Data
vector<Teacher> teachers;
vector<Room> rooms;
vector<Course> courses;
vector<Assignment> schedule;

// Constants
const int SLOTS_PER_DAY = 10; // e.g., 8am to 6pm
const int DAYS = 5;
const int TOTAL_SLOTS = SLOTS_PER_DAY * DAYS;

// --- Simple JSON Parser Helper ---
// Note: This is a very basic parser tailored for this specific problem structure.
// For a production app, use nlohmann/json.

string get_json_value(string json, string key) {
    size_t pos = json.find("\"" + key + "\"");
    if (pos == string::npos) return "";
    pos = json.find(":", pos);
    size_t start = json.find_first_not_of(" \t\n\r", pos + 1);
    size_t end;
    if (json[start] == '"') {
        start++;
        end = json.find('"', start);
        return json.substr(start, end - start);
    } else {
        end = json.find_first_of(",}]", start);
        return json.substr(start, end - start);
    }
}

// Helper to parse arrays of objects is complex without a lib.
// We will assume the input format is strictly controlled by our Node.js server.
// Strategy: Read standard input line by line where each line is a specific data type
// OR rely on a simplified format passed by Node.js.
// DECISION: We will implement a "Simplified Protocol" reader.
// Node.js will convert JSON to:
// TEACHER id name
// ROOM id name capacity
// COURSE id name teacher_id students duration
// CONSTRAINT teacher_id slot_id
// END

void parse_input() {
    string type;
    while (cin >> type) {
        if (type == "TEACHER") {
            Teacher t;
            cin >> t.id >> t.name;
            teachers.push_back(t);
        } else if (type == "ROOM") {
            Room r;
            cin >> r.id >> r.name >> r.capacity;
            rooms.push_back(r);
        } else if (type == "COURSE") {
            Course c;
            cin >> c.id >> c.name >> c.teacher_id >> c.students >> c.duration;
            courses.push_back(c);
        } else if (type == "CONSTRAINT") {
            int t_id, slot;
            cin >> t_id >> slot;
            for (auto& t : teachers) {
                if (t.id == t_id) {
                    t.unavailable_slots.push_back(slot);
                    break;
                }
            }
        } else if (type == "END") {
            break;
        }
    }
}

// --- Backtracking Solver ---

bool is_valid(int course_idx, int room_id, int start_slot) {
    const Course& course = courses[course_idx];
    
    // Check room capacity
    int room_capacity = 0;
    for(const auto& r : rooms) if(r.id == room_id) room_capacity = r.capacity;
    if (room_capacity < course.students) return false;

    // Check time bounds (must fit in same day)
    int day = start_slot / SLOTS_PER_DAY;
    int end_slot = start_slot + course.duration - 1;
    int end_day = end_slot / SLOTS_PER_DAY;
    if (day != end_day) return false;
    if (end_slot >= TOTAL_SLOTS) return false;

    // Check conflicts
    for (const auto& assign : schedule) {
        // Room conflict
        if (assign.room_id == room_id) {
            int assign_end = assign.start_slot + courses[assign.course_id].duration - 1; // Need to lookup course duration. 
            // This is slow, better to store duration in assignment or map.
            // For now, linear scan is fine for small N.
            int current_course_duration = 0;
             for(const auto& c : courses) if(c.id == assign.course_id) current_course_duration = c.duration;
            
            if (!(end_slot < assign.start_slot || start_slot > assign.start_slot + current_course_duration - 1)) {
                return false;
            }
        }
        
        // Teacher conflict
        int assigned_teacher = -1;
        for(const auto& c : courses) if(c.id == assign.course_id) assigned_teacher = c.teacher_id;
        
        if (assigned_teacher == course.teacher_id) {
             int current_course_duration = 0;
             for(const auto& c : courses) if(c.id == assign.course_id) current_course_duration = c.duration;
             
             if (!(end_slot < assign.start_slot || start_slot > assign.start_slot + current_course_duration - 1)) {
                return false;
            }
        }
    }

    // Check Teacher Constraints
    for (const auto& t : teachers) {
        if (t.id == course.teacher_id) {
            for (int slot : t.unavailable_slots) {
                if (slot >= start_slot && slot <= end_slot) return false;
            }
        }
    }

    return true;
}

bool solve(int course_idx) {
    if (course_idx == courses.size()) return true;

    const Course& course = courses[course_idx];

    // Try every room
    for (const auto& room : rooms) {
        // Try every time slot
        for (int slot = 0; slot < TOTAL_SLOTS; slot++) {
            if (is_valid(course_idx, room.id, slot)) {
                schedule.push_back({course.id, room.id, slot});
                if (solve(course_idx + 1)) return true;
                schedule.pop_back();
            }
        }
    }

    return false;
}

// --- Output ---

void print_schedule() {
    cout << "{\"schedule\": [";
    for (size_t i = 0; i < schedule.size(); ++i) {
        cout << "{\"course_id\": " << schedule[i].course_id 
             << ", \"room_id\": " << schedule[i].room_id 
             << ", \"start_slot\": " << schedule[i].start_slot << "}";
        if (i < schedule.size() - 1) cout << ",";
    }
    cout << "]}" << endl;
}

int main() {
    parse_input();
    if (solve(0)) {
        print_schedule();
    } else {
        cout << "{\"error\": \"No solution found\"}" << endl;
    }
    return 0;
}
