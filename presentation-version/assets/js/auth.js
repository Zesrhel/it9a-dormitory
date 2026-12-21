/* Demo authentication: PBKDF2 hashes are for presentation only, not a security boundary. */
(function () {
  "use strict";
  const iterations = 120000;

  async function digest(password, salt) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error("Secure browser cryptography is unavailable. Use localhost or an HTTPS static host.");
    }
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: Uint8Array.from(atob(salt), char => char.charCodeAt(0)), iterations, hash: "SHA-256" },
      material, 256
    );
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }

  const Auth = {
    async createCredential(password) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = btoa(String.fromCharCode(...bytes));
      return { salt, hash: await digest(password, salt) };
    },
    async verify(user, password) {
      return user.passwordHash === await digest(password, user.passwordSalt);
    },
    current() {
      const id = sessionStorage.getItem(DormDB.sessionKey) || localStorage.getItem(DormDB.sessionKey);
      return id ? DormDB.user(id) : null;
    },
    setSession(user, remember) {
      sessionStorage.removeItem(DormDB.sessionKey);
      localStorage.removeItem(DormDB.sessionKey);
      (remember ? localStorage : sessionStorage).setItem(DormDB.sessionKey, user.id);
    },
    logout() {
      sessionStorage.removeItem(DormDB.sessionKey);
      localStorage.removeItem(DormDB.sessionKey);
      location.hash = "#login";
    },
    async login(email, password, remember) {
      const user = DormDB.data.users.find(item => item.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || !(await this.verify(user, password))) throw new Error("The email or password is incorrect.");
      if (user.status !== "active") throw new Error("This account is inactive. Contact the administrator.");
      this.setSession(user, remember);
      location.hash = "#dashboard";
    },
    async register(values) {
      const email = values.email.trim().toLowerCase();
      if (!values.name.trim() || values.name.trim().length > 255) throw new Error("Enter a name of 1 to 255 characters.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
      if (DormDB.data.users.some(user => user.email.toLowerCase() === email)) throw new Error("An account with this email already exists.");
      if (values.password.length < 8) throw new Error("Password must be at least 8 characters.");
      if (values.password !== values.confirmPassword) throw new Error("The password confirmation does not match.");
      if (!values.studentNumber.trim() || DormDB.studentUsers().some(user => user.student.studentNumber.toLowerCase() === values.studentNumber.trim().toLowerCase())) {
        throw new Error("Enter a unique student number.");
      }
      if (!values.course.trim() || !values.yearLevel) throw new Error("Course and year level are required.");
      const credentials = await this.createCredential(values.password);
      const user = {
        id: DormDB.id("usr"), name: values.name.trim(), email, role: "student", status: "active",
        passwordSalt: credentials.salt, passwordHash: credentials.hash,
        createdAt: new Date().toISOString(), profilePicture: "",
        student: {
          studentNumber: values.studentNumber.trim(), course: values.course.trim(),
          yearLevel: values.yearLevel, contactNumber: values.contactNumber.trim()
        }
      };
      DormDB.data.users.push(user);
      DormDB.save();
      this.setSession(user, true);
      location.hash = "#dashboard";
    },
    async changePassword(user, password) {
      if (password.length < 8) throw new Error("Password must be at least 8 characters.");
      const credentials = await this.createCredential(password);
      user.passwordSalt = credentials.salt;
      user.passwordHash = credentials.hash;
      DormDB.save();
    },
    async resetPassword(email, password, confirmPassword) {
      const user = DormDB.data.users.find(item => item.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || user.status !== "active") throw new Error("No active account exists for that email.");
      if (password !== confirmPassword) throw new Error("The password confirmation does not match.");
      await this.changePassword(user, password);
    }
  };
  window.DormAuth = Auth;
})();
