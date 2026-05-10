const Auth = {
    currentUser: null,

    init: () => {
        const saved = Utils.load('session');
        if (saved) {
            Auth.currentUser = saved;
            return true;
        }
        return false;
    },

    login: (name, pin) => {
        let users = Utils.load('users') || {};

        const existingName = Object.keys(users).find(n => n.toLowerCase() === name.toLowerCase());

        if (existingName) {
            if (users[existingName].pin === pin) {
                // Retroactive Card Generation Patch for Older Accounts
                if (!users[existingName].card) {
                    users[existingName].card = {
                        number: `4455 ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)}`,
                        cvv: Math.floor(100 + Math.random() * 900).toString(),
                        expiry: `${(new Date().getMonth() + 1).toString().padStart(2, '0')}/${(new Date().getFullYear() + 4).toString().substr(2, 2)}`
                    };
                    Utils.save('users', users);
                }

                Auth.currentUser = users[existingName];
                Utils.save('session', Auth.currentUser);
                return { success: true };
            } else {
                return { success: false, message: 'Invalid Access PIN' };
            }
        } else {
            return { success: false, message: 'Identity not found. Please register a new vault.' };
        }
    },

    register: (name, pin, mobile) => {
        let users = Utils.load('users') || {};
        const existingName = Object.keys(users).find(n => n.toLowerCase() === name.toLowerCase());

        if (existingName) {
            return { success: false, message: 'Identity already registered. Please login.' };
        }

        const newUser = {
            id: Utils.generateId(),
            displayId: 'SV-' + Math.floor(Math.random() * 900000 + 100000),
            name: name,
            pin: pin,
            email: '',
            mobile: mobile || '',
            avatar: '',
            card: {
                number: `4455 ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)}`,
                cvv: Math.floor(100 + Math.random() * 900).toString(),
                expiry: `${(new Date().getMonth() + 1).toString().padStart(2, '0')}/${(new Date().getFullYear() + 4).toString().substr(2, 2)}`
            },
            createdAt: Date.now(),
            settings: { theme: 'dark', notifications: true }
        };

        users[name] = newUser;
        Utils.save('users', users);
        Auth.currentUser = newUser;
        Utils.save('session', Auth.currentUser);

        Bank.initUserData(newUser.id);
        return { success: true, isNew: true };
    },

    logout: () => {
        localStorage.removeItem('elite_bank_session');
        Auth.currentUser = null;
        window.location.reload();
    },

    updateProfile: (details) => {
        if (!Auth.currentUser) return;

        let users = Utils.load('users');
        const oldName = Auth.currentUser.name;
        const newName = details.name || oldName;

        const userData = users[oldName];
        if (oldName !== newName) {
            delete users[oldName];
        }

        userData.name = newName;
        if (details.email !== undefined) userData.email = details.email;
        if (details.mobile !== undefined) userData.mobile = details.mobile;
        if (details.pin !== undefined && details.pin !== '') userData.pin = details.pin;
        if (details.avatar !== undefined) userData.avatar = details.avatar;

        users[newName] = userData;
        Utils.save('users', users);

        Auth.currentUser = userData;
        Utils.save('session', Auth.currentUser);

        return true;
    }
};
