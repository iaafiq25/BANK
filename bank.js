const Bank = {
    data: null, 

    initUserData: (userId) => {
        const initialData = {
            balance: 0,
            transactions: [],
            lastDepositDate: null,
            lastBalanceViewed: 0, 
            balanceVisibleUntil: 0, 
            notifications: [
                { id: 1, text: 'Welcome to Elite Reserve Private Banking.', date: Date.now(), read: false },
                { id: 2, text: 'Your vault is cryptographically secured.', date: Date.now(), read: false }
            ]
        };
        Utils.save(`account_${userId}`, initialData);
    },

    loadData: () => {
        if (!Auth.currentUser) return;
        Bank.data = Utils.load(`account_${Auth.currentUser.id}`);
        if (!Bank.data) {
            Bank.initUserData(Auth.currentUser.id);
            Bank.data = Utils.load(`account_${Auth.currentUser.id}`);
        }
        Bank.checkBalanceVisibility();
    },

    saveData: () => {
        if (!Auth.currentUser || !Bank.data) return;
        Utils.save(`account_${Auth.currentUser.id}`, Bank.data);
    },

    checkBalanceVisibility: () => {
        const now = Date.now();
        const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
        const ONE_DAY_MS = 24 * 60 * 60 * 1000;

        // Ensure balance is LOCKED on first access
        if (Bank.data.lastBalanceViewed === 0) {
            Bank.data.lastBalanceViewed = now;
            Bank.data.balanceVisibleUntil = 0;
            Bank.saveData();
            return false;
        }

        if (now - Bank.data.lastBalanceViewed >= TEN_DAYS_MS) {
            Bank.data.lastBalanceViewed = now; // Reset the 10-day cycle start point
            Bank.data.balanceVisibleUntil = now + ONE_DAY_MS; // Unlock for 24 hours
            Bank.addNotification("Vault Sync: Balance is now visible for 24 hours.");
            Bank.saveData();
            return true;
        }

        return false;
    },

    isBalanceVisible: () => {
        // Enforce strict 10-day wait from account creation regardless of old local storage bugs
        if (Auth.currentUser && Auth.currentUser.createdAt) {
            const age = Date.now() - Auth.currentUser.createdAt;
            const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
            if (age < TEN_DAYS_MS) {
                return false; 
            }
        }
        return Date.now() < Bank.data.balanceVisibleUntil;
    },

    getNextRevealTime: () => {
        const now = Date.now();
        const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
        
        if (Bank.isBalanceVisible()) {
            const diff = Bank.data.balanceVisibleUntil - now;
            return `Revealed: ${Utils.getTimeLeftDisplay(diff)} left`;
        }

        // Calculate time explicitly based strictly on the 10 day cycle bounds
        const nextReveal = Bank.data.lastBalanceViewed + TEN_DAYS_MS;
        const diff = nextReveal - now;
        return `Syncs In: ${Utils.getTimeLeftDisplay(diff > 0 ? diff : TEN_DAYS_MS)}`;
    },

    canDepositToday: () => {
        if (!Bank.data.lastDepositDate) return true;
        
        const last = new Date(Bank.data.lastDepositDate);
        const now = new Date();
        
        return last.getDate() !== now.getDate() || 
               last.getMonth() !== now.getMonth() || 
               last.getFullYear() !== now.getFullYear();
    },

    deposit: (amount, isExtra = false) => {
        amount = parseFloat(amount);
        if (isNaN(amount) || amount <= 0) return { success: false, message: "Invalid deposit amount." };

        Bank.data.balance += amount;
        Bank.data.lastDepositDate = Date.now();
        
        const trans = {
            id: Utils.generateId(),
            type: 'deposit',
            amount: amount,
            date: Date.now(),
            note: isExtra ? 'Supplemental Deposit' : 'Scheduled Deposit'
        };
        
        Bank.data.transactions.unshift(trans);
        Bank.addNotification(`Deposit of ${Utils.formatCurrency(amount)} BDT confirmed.`);
        Bank.saveData();
        return { success: true };
    },

    withdraw: (amount, reason) => {
        amount = parseFloat(amount);
        if (isNaN(amount) || amount <= 0) return { success: false, message: "Invalid withdrawal amount." };
        if (amount > Bank.data.balance) return { success: false, message: "Insufficient vault funds." };

        Bank.data.balance -= amount;
        
        const trans = {
            id: Utils.generateId(),
            type: 'withdraw',
            amount: amount,
            date: Date.now(),
            note: reason || 'Authorized Withdrawal'
        };
        
        Bank.data.transactions.unshift(trans);
        Bank.addNotification(`Withdrawal of ${Utils.formatCurrency(amount)} BDT authorized. Reason: ${reason}`);
        Bank.saveData();
        return { success: true };
    },

    transfer: (amount, bankName, accountNumber) => {
        amount = parseFloat(amount);
        if (isNaN(amount) || amount <= 0) return { success: false, message: "Invalid transfer amount." };
        if (amount > Bank.data.balance) return { success: false, message: "Insufficient vault funds." };

        Bank.data.balance -= amount;
        
        const trans = {
            id: Utils.generateId(),
            type: 'transfer',
            amount: amount,
            date: Date.now(),
            note: `Wire to ${bankName} (${accountNumber})`
        };
        
        Bank.data.transactions.unshift(trans);
        Bank.addNotification(`Wire transfer of ${Utils.formatCurrency(amount)} BDT to ${bankName} completed.`);
        Bank.saveData();
        return { success: true };
    },

    internalTransfer: async (amount, targetName) => {
        amount = parseFloat(amount);
        if (isNaN(amount) || amount <= 0) return { success: false, message: "Invalid transfer amount." };
        if (amount > Bank.data.balance) return { success: false, message: "Insufficient vault funds." };
        if (targetName.toLowerCase() === Auth.currentUser.name.toLowerCase()) return { success: false, message: "Cannot bridge to yourself." };

        // Pull users from Cloud to ensure we have the target
        if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
            const cloudUsers = await window.CloudDB.pullStateFromCloud('users');
            if (cloudUsers) Utils.save('users', cloudUsers);
        }

        let users = Utils.load('users') || {};
        const realTargetName = Object.keys(users).find(n => n.toLowerCase() === targetName.toLowerCase());
        
        if (!realTargetName) {
            return { success: false, message: "Target identity not found on this network." };
        }

        const targetUser = users[realTargetName];
        
        // Pull target data from Cloud to prevent overwriting cross-device balances
        if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
            const cloudTarget = await window.CloudDB.pullStateFromCloud(`account_${targetUser.id}`);
            if (cloudTarget) localStorage.setItem(`elite_bank_account_${targetUser.id}`, JSON.stringify(cloudTarget));
        }

        let targetData = Utils.load(`account_${targetUser.id}`);
        if (!targetData) return { success: false, message: "Target vault data corrupted." };

        Bank.data.balance -= amount;
        Bank.data.transactions.unshift({
            id: Utils.generateId(), type: 'transfer', amount: amount, date: Date.now(), note: `P2P bridge to ${realTargetName}`
        });
        
        targetData.balance += amount;
        targetData.transactions.unshift({
            id: Utils.generateId(), type: 'deposit', amount: amount, date: Date.now(), note: `P2P bridge from ${Auth.currentUser.name}`
        });
        targetData.notifications.unshift({
            id: Utils.generateId(), text: `Received Node Transfer of ${Utils.formatCurrency(amount)} BDT from ${Auth.currentUser.name}`, date: Date.now(), read: false
        });

        Bank.addNotification(`Successfully beamed ${Utils.formatCurrency(amount)} BDT to ${realTargetName}.`);
        Bank.saveData();
        Utils.save(`account_${targetUser.id}`, targetData);
        return { success: true };
    },

    addNotification: (text) => {
        const noti = {
            id: Utils.generateId(),
            text: text,
            date: Date.now(),
            read: false
        };
        Bank.data.notifications.unshift(noti);
        
        if ("Notification" in window && Notification.permission === "granted") {
            const n = new Notification("Elite Reserve", { body: text, icon: 'https://cdn-icons-png.flaticon.com/512/3241/3241183.png' });
            setTimeout(() => n.close(), 5000);
        }
    },

    getUnreadCount: () => {
        return Bank.data.notifications.filter(n => !n.read).length;
    },

    markNotificationsRead: () => {
        Bank.data.notifications.forEach(n => n.read = true);
        Bank.saveData();
    }
};
