/* Presentation-only data layer. This is browser storage, not a secure database. */
(function () {
  "use strict";

  const KEY = "dormhub.presentation.data.v1";
  const SESSION_KEY = "dormhub.presentation.user";
  const DB = {
    data: null,
    sessionKey: SESSION_KEY,
    async init() {
      try {
        const stored = localStorage.getItem(KEY);
        if (stored) {
          this.data = JSON.parse(stored);
          if (!this.data || !Array.isArray(this.data.users)) throw new Error("Stored demo data has an invalid format.");
          this.data.activities ||= [];
          this.data.applications ||= [];
          this.data.rooms ||= [];
          this.data.allocations ||= [];
          return;
        }
        this.data = await this.makeDemoData();
        this.save();
      } catch (error) {
        throw new Error("DormHub could not load browser storage. Enable local storage and reload. " + error.message);
      }
    },
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (error) {
        throw new Error("Could not save demo data. Browser storage may be full or disabled. " + error.message);
      }
    },
    async makeDemoData() {
      const users = [];
      const specs = [
        ["System Administrator", "admin@dorm.com", "admin", null],
        ["Dorm Manager", "manager@dorm.com", "dorm_manager", null],
        ["Juan Dela Cruz", "juan@student.com", "student", ["STU-2026-001", "BS Computer Science", "3rd Year", "09171234567"]],
        ["Maria Santos", "maria@student.com", "student", ["STU-2026-002", "BS Information Technology", "2nd Year", "09181234567"]],
        ["Pedro Reyes", "pedro@student.com", "student", ["STU-2026-003", "BS Computer Engineering", "4th Year", "09191234567"]],
        ["Ana Garcia", "ana@student.com", "student", ["STU-2026-004", "BS Computer Science", "1st Year", "09201234567"]],
        ["Carlos Tan", "carlos@student.com", "student", ["STU-2026-005", "BS Information Technology", "3rd Year", "09211234567"]]
      ];
      for (let i = 0; i < specs.length; i++) {
        const [name, email, role, studentInfo] = specs[i];
        const credentials = await window.DormAuth.createCredential("password");
        users.push({
          id: "usr-" + (i + 1), name, email, role, status: "active",
          passwordSalt: credentials.salt, passwordHash: credentials.hash,
          createdAt: new Date(Date.now() - (30 - i) * 86400000).toISOString(),
          profilePicture: "",
          student: studentInfo ? {
            studentNumber: studentInfo[0], course: studentInfo[1],
            yearLevel: studentInfo[2], contactNumber: studentInfo[3]
          } : null
        });
      }
      const rooms = [
        ["RM-101", 4], ["RM-102", 4], ["RM-201", 2], ["RM-202", 2], ["RM-301", 6]
      ].map((room, i) => ({
        id: "room-" + (i + 1), number: room[0], capacity: room[1],
        status: "active", createdAt: new Date(Date.now() - i * 86400000).toISOString()
      }));
      const applications = [
        {
          id: "app-1", studentId: "usr-3", roomId: "room-1", status: "approved",
          remarks: "Approved for Room RM-101",
          appliedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
          reviewedAt: new Date(Date.now() - 3 * 86400000).toISOString()
        },
        {
          id: "app-2", studentId: "usr-4", roomId: "room-1", status: "pending",
          remarks: "Requesting accommodation for the semester",
          appliedAt: new Date(Date.now() - 86400000).toISOString(), reviewedAt: null
        }
      ];
      const allocations = [{
        id: "alloc-1", studentId: "usr-3", roomId: "room-1", status: "active",
        dateAssigned: new Date(Date.now() - 3 * 86400000).toISOString()
      }];
      return { users, rooms, applications, allocations, activities: [] };
    },
    async restoreDemoAccounts() {
      const specs = [
        ["System Administrator", "admin@dorm.com", "admin", null],
        ["Dorm Manager", "manager@dorm.com", "dorm_manager", null],
        ["Juan Dela Cruz", "juan@student.com", "student", ["STU-2026-001", "BS Computer Science", "3rd Year", "09171234567"]],
        ["Maria Santos", "maria@student.com", "student", ["STU-2026-002", "BS Information Technology", "2nd Year", "09181234567"]],
        ["Pedro Reyes", "pedro@student.com", "student", ["STU-2026-003", "BS Computer Engineering", "4th Year", "09191234567"]],
        ["Ana Garcia", "ana@student.com", "student", ["STU-2026-004", "BS Computer Science", "1st Year", "09201234567"]],
        ["Carlos Tan", "carlos@student.com", "student", ["STU-2026-005", "BS Information Technology", "3rd Year", "09211234567"]]
      ];

      for (const [name, email, role, info] of specs) {
        let user = this.data.users.find(item => item.email.toLowerCase() === email);
        const credentials = await window.DormAuth.createCredential("password");

        if (!user) {
          user = {
            id: this.id("usr"),
            name,
            email,
            createdAt: new Date().toISOString(),
            profilePicture: "",
            student: null
          };
          this.data.users.push(user);
        }

        user.role = role;
        user.status = "active";
        user.deletedAt = null;
        user.passwordSalt = credentials.salt;
        user.passwordHash = credentials.hash;

        if (info && !user.student) {
          user.student = {
            studentNumber: info[0],
            course: info[1],
            yearLevel: info[2],
            contactNumber: info[3]
          };
        }
      }

      this.save();
    },
    id(prefix) {
      return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    },
    user(id) { return this.data.users.find(user => user.id === id) || null; },
    room(id) { return this.data.rooms.find(room => room.id === id) || null; },
    studentUsers() { return this.data.users.filter(user => user.role === "student" && user.student); },
    allocationsForRoom(roomId, status) {
      return this.data.allocations.filter(item => item.roomId === roomId && (!status || item.status === status));
    },
    pendingForRoom(roomId) {
      return this.data.applications.filter(item => item.roomId === roomId && item.status === "pending");
    },
    availableSlots(room) {
      return Math.max(0, room.capacity - this.allocationsForRoom(room.id, "active").length - this.pendingForRoom(room.id).length);
    },
    hasPendingApplication(userId) {
      return this.data.applications.some(item => item.studentId === userId && item.status === "pending");
    },
    activeAllocation(userId) {
      return this.data.allocations.find(item => item.studentId === userId && item.status === "active") || null;
    },
    log(actor, type, description) {
      this.data.activities.unshift({
        id: this.id("activity"), actorId: actor.id, type, description, createdAt: new Date().toISOString()
      });
      this.data.activities = this.data.activities.slice(0, 100);
    },
    reset() {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      this.data = null;
    }
  };
  window.DormDB = DB;
})();
