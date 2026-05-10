document.addEventListener('DOMContentLoaded', () => {
    let booted = false;
    const bootApp = () => {
        if (booted) return;
        booted = true;
        initApp();
    };

    if (window.CloudDB) {
        bootApp();
    } else {
        const checkCloud = setInterval(() => {
            if (window.CloudDB) {
                clearInterval(checkCloud);
                bootApp();
            }
        }, 50);
        setTimeout(() => {
            clearInterval(checkCloud);
            bootApp();
        }, 2000);
    }
});

async function initApp() {
    const urlParams = new URLSearchParams(window.location.search);
    const payId = urlParams.get('payId');
    const payName = urlParams.get('payName');
    
    // Sync Users List Before Doing Anything
    if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
        const cloudUsers = await window.CloudDB.pullStateFromCloud('users');
        if (cloudUsers) {
            localStorage.setItem('elite_bank_users', JSON.stringify(cloudUsers));
        }
    }

    if (payId && payName) {
        showPaymentScreen(payId, payName);
        return;
    }

    const isLoggedIn = Auth.init();
    if (isLoggedIn) {
        // Sync specific user data
        if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
            const cloudAccount = await window.CloudDB.pullStateFromCloud(`account_${Auth.currentUser.id}`);
            if (cloudAccount) {
                localStorage.setItem(`elite_bank_account_${Auth.currentUser.id}`, JSON.stringify(cloudAccount));
            }
        }
        Bank.loadData();
        showScreen('dashboard-screen');
        updateDashboard();
        initVanillaTilt();
    } else {
        showScreen('login-screen');
        initVanillaTilt();
    }

    setupEventListeners();
    
    if ("Notification" in window && Notification.permission !== "denied") {
        Notification.requestPermission();
    }
}

function initVanillaTilt() {
    if (typeof VanillaTilt !== 'undefined') {
        VanillaTilt.init(document.querySelectorAll("#premium-card"), {
            max: 12, speed: 400, glare: true, "max-glare": 0.2, scale: 1.02
        });
        VanillaTilt.init(document.querySelectorAll(".login-wrapper"), {
            max: 5, speed: 400, glare: false
        });
    }
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function setupEventListeners() {
    // Auth Logging
    document.getElementById('login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button');
        const ogContent = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        setTimeout(async () => {
            const name = document.getElementById('username').value;
            const pin = document.getElementById('pin').value;
            const result = Auth.login(name, pin);
            
            if (result.success) {
                if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
                    const cloudAccount = await window.CloudDB.pullStateFromCloud(`account_${Auth.currentUser.id}`);
                    if (cloudAccount) {
                        localStorage.setItem(`elite_bank_account_${Auth.currentUser.id}`, JSON.stringify(cloudAccount));
                    }
                }
                Bank.loadData();
                showScreen('dashboard-screen');
                updateDashboard();
                initVanillaTilt();
                Utils.showToast("Authentication Successful", "success");
            } else {
                Utils.showToast(result.message, "error");
                btn.innerHTML = ogContent;
            }
        }, 800); 
    });

    // Auth Registration Toggles
    document.getElementById('toggle-register')?.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('login-module').style.display = 'none';
        document.getElementById('register-module').style.display = 'block';
    });

    document.getElementById('toggle-login')?.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('register-module').style.display = 'none';
        document.getElementById('login-module').style.display = 'block';
    });

    // Auth Register Submit
    document.getElementById('register-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button');
        const ogContent = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        setTimeout(() => {
            const name = document.getElementById('reg-username').value;
            const mobile = document.getElementById('reg-mobile').value;
            const pin = document.getElementById('reg-pin').value;
            
            const result = Auth.register(name, pin, mobile);
            
            if (result.success) {
                Bank.loadData();
                showScreen('dashboard-screen');
                updateDashboard();
                initVanillaTilt();
                Utils.showToast("Vault Provisioned Successfully", "success");
            } else {
                Utils.showToast(result.message, "error");
                btn.innerHTML = ogContent;
            }
        }, 800);
    });

    // Inline Action Grid Events
    document.getElementById('inline-dep-btn').addEventListener('click', handleInlineDeposit);
    document.getElementById('inline-with-btn').addEventListener('click', handleInlineWithdraw);
    document.getElementById('inline-trans-btn').addEventListener('click', handleInlineTransfer);
    
    // Modals
    document.querySelector('.modal-close').addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
        if (e.target.id === 'modal-container') closeModal();
    });

    // Top Nav Interactions
    document.getElementById('profile-trigger').addEventListener('click', openProfileModal);
    document.getElementById('noti-btn').addEventListener('click', openNotificationsModal);

    // Dashboard interactions
    document.getElementById('privacy-toggle').addEventListener('click', togglePrivacyMode);
    
    // Interactive Titanium Card Control Dock
    const freezeBtn = document.getElementById('btn-freeze-card');
    const freezeOverlay = document.getElementById('freeze-overlay');
    const freezeText = document.getElementById('freeze-text');
    let isFrozen = false;
    
    if (freezeBtn) {
        freezeBtn.addEventListener('click', () => {
            isFrozen = !isFrozen;
            if (isFrozen) {
                freezeOverlay.classList.add('active');
                freezeBtn.classList.add('frozen');
                freezeText.textContent = "Unfreeze";
                Utils.showToast("Titanium Card locked successfully", "info");
            } else {
                freezeOverlay.classList.remove('active');
                freezeBtn.classList.remove('frozen');
                freezeText.textContent = "Freeze";
                Utils.showToast("Titanium Card unlocked", "success");
            }
        });
    }

    const revealBtn = document.getElementById('btn-reveal-card');
    const cardNumberEl = document.getElementById('digital-card-number');
    const expiryBlock = document.getElementById('c-expiry-block');
    const cvvBlock = document.getElementById('c-cvv-block');
    let revealTimer;

    const hideCardDetails = () => {
        const lastFour = Auth.currentUser.card.number.slice(-4);
        cardNumberEl.classList.remove('revealed');
        cardNumberEl.innerHTML = `<span>••••</span> <span>••••</span> <span>••••</span> <span class="visible">${lastFour}</span>`;
        if(expiryBlock) expiryBlock.style.display = 'block';
        if(cvvBlock) cvvBlock.style.display = 'none';
    };

    if (revealBtn) {
        revealBtn.addEventListener('mousedown', () => {
            if(isFrozen) return Utils.showToast("Cannot reveal frozen card", "error");
            cardNumberEl.classList.add('revealed');
            cardNumberEl.innerHTML = Auth.currentUser.card.number;
            if(expiryBlock) expiryBlock.style.display = 'none';
            if(cvvBlock) cvvBlock.style.display = 'block';
        });
        revealBtn.addEventListener('mouseup', hideCardDetails);
        revealBtn.addEventListener('mouseleave', hideCardDetails);
        
        revealBtn.addEventListener('touchstart', (e) => {
            if(isFrozen) return Utils.showToast("Cannot reveal frozen card", "error");
            e.preventDefault();
            cardNumberEl.classList.add('revealed');
            cardNumberEl.innerHTML = Auth.currentUser.card.number;
            if(expiryBlock) expiryBlock.style.display = 'none';
            if(cvvBlock) cvvBlock.style.display = 'block';
        }, {passive: false});
        revealBtn.addEventListener('touchend', hideCardDetails);
    }

    document.getElementById('btn-share-card')?.addEventListener('click', () => {
        const payUrl = `${window.location.href.split('?')[0]}?payId=${encodeURIComponent(Auth.currentUser.id)}&payName=${encodeURIComponent(Auth.currentUser.name)}`;
        navigator.clipboard.writeText(payUrl);
        Utils.showToast("Public Payment Link copied to clipboard", "success");
    });

    document.getElementById('btn-limit-card')?.addEventListener('click', () => {
        Utils.showToast("Virtual limits opened in settings", "info");
    });
    
    document.getElementById('card-qr-scan')?.addEventListener('click', () => {
        if(isFrozen) return Utils.showToast("Cannot scan QR on frozen card", "error");
        openQRModal();
    });

    // Refresh timers every minute
    setInterval(() => {
        if (Auth.currentUser && Bank.data) updateDashboard();
    }, 60000);
}

let isPrivacyMode = true;
function togglePrivacyMode() {
    isPrivacyMode = !isPrivacyMode;
    const icon = document.getElementById('privacy-icon');
    icon.className = isPrivacyMode ? 'fas fa-eye-slash' : 'fas fa-eye';
    updateDashboard();
    Utils.showToast(isPrivacyMode ? "Privacy Shield Activated" : "Privacy Shield Deactivated", "info");
}

function updateDashboard() {
    if (!Auth.currentUser || !Bank.data) return;

    // Profile Data
    document.getElementById('user-display-name').textContent = Auth.currentUser.name;
    document.getElementById('card-holder-name').textContent = Auth.currentUser.name;
    
    const avatarEl = document.getElementById('user-avatar');
    if(Auth.currentUser.avatar) {
        avatarEl.innerHTML = `<img src="${Auth.currentUser.avatar}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        avatarEl.style.background = 'none';
        avatarEl.style.border = '2px solid var(--gold-primary)';
    } else {
        avatarEl.innerHTML = Auth.currentUser.name.substring(0, 2).toUpperCase();
        avatarEl.style.background = 'var(--gold-primary)';
    }

    // Sync Dynamic Virtual Card Details
    if (Auth.currentUser.card) {
        document.getElementById('card-last-four').textContent = Auth.currentUser.card.number.slice(-4);
        document.querySelector('#c-expiry-block .c-date').textContent = Auth.currentUser.card.expiry;
        document.querySelector('#c-cvv-block .c-date').textContent = Auth.currentUser.card.cvv;
    }

    // Balance Engine
    const balanceEl = document.getElementById('balance-amount');
    const timerEl = document.getElementById('balance-access-timer');
    
    Bank.checkBalanceVisibility(); // Force check

    if (Bank.isBalanceVisible() && !isPrivacyMode) {
        balanceEl.textContent = Utils.formatCurrency(Bank.data.balance);
        balanceEl.classList.remove('masked');
    } else {
        balanceEl.textContent = "******";
        balanceEl.classList.add('masked');
    }
    
    timerEl.innerHTML = `<i class="fas ${Bank.isBalanceVisible() ? 'fa-unlock' : 'fa-lock'} clock-icon"></i> 
                         <span>${Bank.getNextRevealTime()}</span>`;

    // Notifications state
    const badge = document.getElementById('noti-badge');
    const unread = Bank.getUnreadCount();
    badge.textContent = unread;
    badge.style.display = unread > 0 ? 'flex' : 'none';

    renderTransactions();
}

function renderTransactions() {
    const list = document.getElementById('transaction-list');
    const transactions = Bank.data.transactions;

    if (transactions.length === 0) {
        list.innerHTML = `
            <div class="empty-ledger">
                <i class="fas fa-file-invoice-dollar"></i>
                <p>No records found in ledger.</p>
            </div>`;
        return;
    }

    list.innerHTML = transactions.map(t => {
        let iconClass = 'up'; let icon = 'fa-arrow-down'; let amountClass = 'success'; let prefix = '+';
        if (t.type === 'withdraw') { iconClass = 'down'; icon = 'fa-arrow-up'; amountClass = 'danger'; prefix = '-'; }
        if (t.type === 'transfer') { iconClass = 'transfer'; icon = 'fa-building-columns'; amountClass = 'neutral'; prefix = '-'; }

        return `
        <div class="transaction-item">
            <div class="t-left">
                <div class="t-icon ${iconClass}">
                    <i class="fas ${icon}"></i>
                </div>
                <div class="t-details">
                    <span class="t-note">${t.note}</span>
                    <span class="t-time">${Utils.formatDate(t.date)}</span>
                </div>
            </div>
            <div class="t-right ${amountClass}">
                ${prefix}${Utils.formatCurrency(t.amount)}
            </div>
        </div>
    `}).join('');
}

// Modal System Architecture
function openModal(content, isLarge = false) {
    document.getElementById('modal-body').innerHTML = content;
    const container = document.getElementById('modal-container');
    const dialog = container.querySelector('.modal-dialog');
    
    if(isLarge) {
        dialog.classList.add('modal-lg');
    } else {
        dialog.classList.remove('modal-lg');
    }

    container.style.display = 'flex';
    setTimeout(() => container.style.opacity = '1', 10);
}

function closeModal() {
    const container = document.getElementById('modal-container');
    container.style.opacity = '0';
    setTimeout(() => {
        container.style.display = 'none';
        document.getElementById('modal-body').innerHTML = '';
    }, 300);
}

function handleInlineDeposit() {
    const amountInput = document.getElementById('inline-dep-amount');
    const amount = amountInput.value;
    const canDeposit = Bank.canDepositToday();
    
    if (!amount) return Utils.showToast("Enter an amount.", "error");

    const res = Bank.deposit(amount, !canDeposit);
    if (res.success) {
        updateDashboard();
        amountInput.value = '';
        Utils.showToast("Deposit Executed Successfully", "success");
    } else {
        Utils.showToast(res.message, "error");
    }
}

function handleInlineWithdraw() {
    const amountInput = document.getElementById('inline-with-amount');
    const reasonInput = document.getElementById('inline-with-reason');
    const amount = amountInput.value;
    const reason = reasonInput.value;
    
    if (!amount) return Utils.showToast("Enter an amount.", "error");

    const res = Bank.withdraw(amount, reason);
    if (res.success) {
        updateDashboard();
        amountInput.value = '';
        reasonInput.value = '';
        Utils.showToast("Withdrawal Authorized", "success");
    } else {
        Utils.showToast(res.message, "error");
    }
}

async function handleInlineTransfer() {
    const amountInput = document.getElementById('inline-trans-amount');
    const targetInput = document.getElementById('inline-trans-target');
    
    const amount = amountInput.value;
    const target = targetInput.value;
    
    if(!target || !amount) {
        return Utils.showToast("Please declare a target identity and amount.", "error");
    }

    const btn = document.getElementById('inline-trans-btn');
    const ogHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Target Acquisition...';
    btn.disabled = true;

    const res = await Bank.internalTransfer(amount, target);
    
    btn.innerHTML = ogHtml;
    btn.disabled = false;

    if (res.success) {
        updateDashboard();
        amountInput.value = '';
        targetInput.value = '';
        Utils.showToast(`Node Bridge established. Target funded.`, "success");
    } else {
        Utils.showToast(res.message, "error");
    }
}

function openProfileModal() {
    const user = Auth.currentUser;
    const content = `
        <div class="profile-modal-header" style="text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px;">
            <div class="profile-avatar-large" style="width: 90px; height: 90px; border-radius: 50%; overflow: hidden; border: 3px solid var(--gold-primary); margin: 0 auto; position: relative;">
                <img id="modal-avatar-preview" src="${user.avatar || 'https://i.pravatar.cc/150?u=' + user.id}" alt="Avatar" style="width: 100%; height: 100%; object-fit: cover;">
                <label for="avatar-upload" class="upload-btn" style="position:absolute; bottom:0; padding:4px; width:100%; text-align:center; background:rgba(0,0,0,0.6); cursor:pointer;"><i class="fas fa-camera"></i></label>
                <input type="file" id="avatar-upload" accept="image/*" style="display:none;">
            </div>
            <div>
                <h2 style="color:var(--gold-primary); font-family:var(--font-serif); margin-bottom: 2px;">${user.name}</h2>
                <div style="background: rgba(212,175,55,0.1); padding: 5px 15px; border-radius: 20px; display: inline-flex; align-items: center; gap: 8px; border: 1px solid rgba(212,175,55,0.3); margin-top: 5px;">
                    <i class="fas fa-fingerprint text-gold"></i>
                    <span style="font-family: var(--font-num); color: var(--gold-primary); font-size: 1.1rem; letter-spacing: 2px;">${user.displayId || 'SV-000000'}</span>
                </div>
                <p style="color:var(--text-low); font-size: 0.7rem; margin-top: 6px; letter-spacing: 1px;">SOVEREIGN BANK ID</p>
            </div>
        </div>
        
        <div class="form-group" style="padding-top: 15px;">
            <div class="input-container">
                <i class="fas fa-user config-icon"></i>
                <input type="text" id="prof-name" placeholder="Full Name" value="${user.name}">
            </div>
        </div>
        <div class="form-group">
            <div class="input-container">
                <i class="fas fa-envelope config-icon"></i>
                <input type="email" id="prof-email" placeholder="Recovery Email" value="${user.email || ''}">
            </div>
        </div>
        <div class="form-group">
            <div class="input-container">
                <i class="fas fa-phone config-icon"></i>
                <input type="tel" id="prof-mobile" placeholder="Mobile Number" value="${user.mobile || ''}">
            </div>
        </div>
        <div class="form-group">
            <div class="input-container">
                <i class="fas fa-lock config-icon"></i>
                <input type="password" id="prof-pin" placeholder="Update Secure PIN (Optional)">
            </div>
        </div>
        
        <div style="display:flex; gap: 15px; margin-top: 15px;">
            <button id="save-prof-btn" class="modal-btn" style="flex:1;">Update Identity</button>
            <button id="logout-btn" class="modal-btn" style="background: var(--surface-2); color: var(--danger); border: 1px solid var(--border-strong); flex:1;">
                Terminate Session <i class="fas fa-power-off"></i>
            </button>
        </div>

        <div style="margin-top: 25px; border-top: 1px solid var(--border-subtle); padding-top: 15px;">
            <p style="color:var(--text-med); font-size: 0.75rem; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 12px; display:flex; align-items:center; gap:8px;"><i class="fas fa-database text-gold"></i> Local Dataset Backup</p>
            <div style="display:flex; gap:10px;">
                <button id="download-dataset-btn" class="modal-btn" style="background:var(--surface-2); border:1px solid var(--gold-primary); color:var(--text-high); flex:1; padding:10px; font-size:0.85rem;">
                    <i class="fas fa-file-export" style="color:var(--gold-primary);"></i> Export JSON
                </button>
                <button id="import-dataset-btn" class="modal-btn" style="background:var(--surface-2); border:1px solid var(--success); color:var(--text-high); flex:1; padding:10px; font-size:0.85rem;">
                    <i class="fas fa-file-import" style="color:var(--success);"></i> Restore Data
                </button>
            </div>
            <input type="file" id="dataset-upload" accept=".json" style="display:none;">
        </div>
    `;
    openModal(content);
    
    // Avatar Upload Logic
    document.getElementById('avatar-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('modal-avatar-preview').src = e.target.result;
                Utils.showToast("Avatar prepared for update", "info");
            };
            reader.readAsDataURL(file);
        }
    });

    document.getElementById('logout-btn').addEventListener('click', Auth.logout);

    // Dataset Management Logic
    document.getElementById('download-dataset-btn').addEventListener('click', () => {
        const payload = {
            id: Auth.currentUser.id,
            profile: Auth.currentUser,
            vault: Bank.data,
            timestamp: Date.now(),
            version: "Sovereign Elite v1"
        };
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload, null, 2));
        const dlAnchor = document.createElement('a');
        dlAnchor.setAttribute("href", dataStr);
        dlAnchor.setAttribute("download", `SovereignRealm_${Auth.currentUser.name.replace(/\s+/g,'_')}.json`);
        document.body.appendChild(dlAnchor);
        dlAnchor.click();
        dlAnchor.remove();
        Utils.showToast("Local Dataset Exported Successfully", "success");
    });

    document.getElementById('import-dataset-btn').addEventListener('click', () => {
        document.getElementById('dataset-upload').click();
    });

    document.getElementById('dataset-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if(!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const payload = JSON.parse(e.target.result);
                if(!payload.id || !payload.profile || !payload.vault) throw new Error("Invalid structure");
                
                let users = Utils.load('users') || {};
                users[payload.profile.name] = payload.profile;
                Utils.save('users', users);
                
                Auth.currentUser = payload.profile;
                Utils.save('session', Auth.currentUser);
                
                Utils.save(`account_${payload.id}`, payload.vault);
                Bank.data = payload.vault;
                
                updateDashboard();
                closeModal();
                Utils.showToast("Dataset successfully restored and injected!", "success");
            } catch (err) {
                Utils.showToast("Dataset corruption detected.", "error");
            }
        };
        reader.readAsText(file);
    });
    
    document.getElementById('save-prof-btn').addEventListener('click', () => {
        const updates = {
            name: document.getElementById('prof-name').value,
            email: document.getElementById('prof-email').value,
            mobile: document.getElementById('prof-mobile').value,
            pin: document.getElementById('prof-pin').value || undefined,
            avatar: document.getElementById('modal-avatar-preview').src
        };
        
        if (!updates.name) return Utils.showToast("Name cannot be empty", "error");
        if (updates.pin && updates.pin.length < 4) return Utils.showToast("PIN must be at least 4 chars", "error");

        Auth.updateProfile(updates);
        updateDashboard();
        closeModal();
    });
}

function openQRModal() {
    const content = `
        <div style="text-align: center; margin-bottom: 25px;">
            <div style="width: 80px; height: 80px; border-radius: 20px; background: rgba(212,175,55,0.1); color: var(--gold-primary); font-size: 2.5rem; display: inline-flex; justify-content: center; align-items: center; margin-bottom: 15px; border: 1px solid rgba(212,175,55,0.3);">
                <i class="fas fa-qrcode"></i>
            </div>
            <h2 style="font-family: var(--font-serif); margin-bottom: 5px;">Secure QR Link</h2>
            <p style="color: var(--text-med); font-size: 0.85rem;">Scan bridge authenticated. Deposit target linked.</p>
        </div>
        <div class="form-group">
            <input type="number" id="qr-dep-amount" class="lux-input" placeholder="Enter Deposit Amount (BDT)" style="width: 100%; border-radius: 12px; font-size: 1.1rem; text-align: center;" autofocus>
        </div>
        <button id="confirm-qr-btn" class="modal-btn" style="border-radius: 12px; margin-top: 15px;">
            Bridge Funds <i class="fas fa-satellite-dish" style="margin-left:8px;"></i>
        </button>
    `;
    openModal(content);
    
    document.getElementById('confirm-qr-btn').addEventListener('click', () => {
        const amount = document.getElementById('qr-dep-amount').value;
        if(!amount) return Utils.showToast("Enter amount to bridge", "error");
        
        // QR transfer explicitly bypasses standard daily limit mapping
        const res = Bank.deposit(amount, true); 
        if (res.success) {
            updateDashboard();
            closeModal();
            Utils.showToast("QR Transfer Bridged Successfully", "success");
        } else {
            Utils.showToast(res.message, "error");
        }
    });
}

function openNotificationsModal() {
    const notifications = Bank.data.notifications;
    const content = `
        <div class="noti-header">
            <h2>System Alerts</h2>
            <p>Recent security logs and transaction updates</p>
        </div>
        <div class="noti-feed">
            ${notifications.length === 0 ? '<div style="color: var(--text-med); padding: 10px 0; text-align: center;">No system logs available.</div>' : 
                notifications.map(n => {
                    let iconClass = 'fa-bell';
                    let colClass = '';
                    if (n.text.includes('Deposit')) { iconClass = 'fa-arrow-down'; colClass = 'text-success'; }
                    if (n.text.includes('Withdrawal')) { iconClass = 'fa-arrow-up'; colClass = 'text-danger'; }
                    if (n.text.includes('Wire')) { iconClass = 'fa-exchange-alt'; colClass = 'text-gold'; }
                    if (n.text.includes('Vault')) { iconClass = 'fa-shield-halved'; colClass = 'text-gold'; }

                    return `
                    <div class="noti-item-pro ${!n.read ? 'unread' : ''}">
                        <div class="noti-icon ${colClass}"><i class="fas ${iconClass}"></i></div>
                        <div class="noti-content">
                            <p>${n.text}</p>
                            <span class="noti-time"><i class="far fa-clock"></i> ${Utils.formatDate(n.date)}</span>
                        </div>
                        ${!n.read ? '<div class="unread-dot"></div>' : ''}
                    </div>
                    `;
                }).join('')}
        </div>
    `;
    openModal(content);
    Bank.markNotificationsRead();
    updateDashboard();
}

function showPaymentScreen(payId, payName) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('payment-screen').classList.add('active');
    
    const displayHtml = `
        <div class="titanium-card" style="margin: 0 auto; pointer-events: none; transform: scale(0.9); box-shadow: 0 10px 40px rgba(212,175,55,0.15);">
            <div class="card-texture"></div>
            <div class="card-content">
                <div class="c-top">
                    <div class="chip-group">
                        <i class="fas fa-microchip chip-icon"></i>
                        <i class="fas fa-wifi fa-rotate-90 contactless-icon"></i>
                    </div>
                    <div class="c-top-right">
                        <span class="card-tier" style="border-color: var(--gold-primary); color: var(--gold-primary);">SYSTEM TARGET</span>
                    </div>
                </div>
                <div class="c-middle">
                    <div class="card-number">
                        <span>••••</span> <span>••••</span> <span>••••</span> <span class="visible" style="color:#fff;">TRGT</span>
                    </div>
                </div>
                <div class="c-bottom">
                    <div class="c-info">
                        <label style="color:var(--gold-primary);">DESIGNATED RECEIVER</label>
                        <div class="c-name" style="color:#fff; font-size:1.2rem;">${decodeURIComponent(payName)}</div>
                    </div>
                    <i class="fab fa-cc-mastercard brand-logo"></i>
                </div>
            </div>
        </div>
    `;
    
    document.getElementById('payment-card-display').innerHTML = displayHtml;
    
    const payBtn = document.getElementById('guest-pay-btn');
    payBtn.addEventListener('click', async () => {
        const amount = document.getElementById('guest-pay-amount').value;
        if (!amount || isNaN(amount) || amount <= 0) return Utils.showToast("Enter a valid transfer amount", "error");
        
        const ogContent = payBtn.innerHTML;
        payBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Transmitting...';
        payBtn.disabled = true;

        if (window.CloudDB && typeof window.CloudDB.pullStateFromCloud === 'function') {
            const cloudTarget = await window.CloudDB.pullStateFromCloud(`account_${decodeURIComponent(payId)}`);
            if (cloudTarget) localStorage.setItem(`elite_bank_account_${decodeURIComponent(payId)}`, JSON.stringify(cloudTarget));
        }

        let targetData = Utils.load(`account_${decodeURIComponent(payId)}`);
        if (!targetData) {
            payBtn.innerHTML = ogContent;
            payBtn.disabled = false;
            return Utils.showToast("Transmission Error: Target vault cannot be located on this node", "error");
        }
        
        targetData.balance += parseFloat(amount);
        targetData.transactions.unshift({
            id: Utils.generateId(),
            type: 'deposit',
            amount: parseFloat(amount),
            date: Date.now(),
            note: 'External Vault Transmission'
        });
        targetData.notifications.unshift({
            id: Utils.generateId(),
            text: `Public Link Transfer: Received ${Utils.formatCurrency(amount)} BDT into your vault.`,
            date: Date.now(),
            read: false
        });
        
        Utils.save(`account_${decodeURIComponent(payId)}`, targetData);
        Utils.showToast("Funds successfully encrypted and transmitted!", "success");
        
        payBtn.innerHTML = '<i class="fas fa-check"></i> Transmitted';
        payBtn.style.background = 'var(--success)';
        payBtn.disabled = true;
        
        setTimeout(() => {
            window.location.href = window.location.href.split('?')[0];
        }, 3000);
    });
}
