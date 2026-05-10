const Utils = {
    save: (key, data) => {
        localStorage.setItem(`elite_bank_${key}`, JSON.stringify(data));
        // Background sync to Firebase if the Cloud Module is initialized
        if (window.CloudDB && typeof window.CloudDB.pushStateToCloud === 'function') {
            window.CloudDB.pushStateToCloud(key, data);
        }
    },
    load: (key) => {
        const data = localStorage.getItem(`elite_bank_${key}`);
        return data ? JSON.parse(data) : null;
    },
    formatCurrency: (amount) => {
        return new Intl.NumberFormat('en-BD', {
            style: 'currency',
            currency: 'BDT',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount).replace('BDT', '').trim();
    },
    formatDate: (timestamp) => {
        const date = new Date(timestamp);
        return date.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    },
    showToast: (message, type = 'info') => {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let icon = 'fa-info-circle';
        let glowColor = 'rgba(34, 211, 238, 0.5)';
        if (type === 'success') { icon = 'fa-check-circle'; glowColor = 'rgba(16, 185, 129, 0.5)'; }
        if (type === 'error') { icon = 'fa-exclamation-circle'; glowColor = 'rgba(244, 63, 94, 0.5)'; }

        toast.innerHTML = `
            <i class="fas ${icon}" style="color: ${type==='success'?'#10b981':type==='error'?'#f43f5e':'#22d3ee'}"></i>
            <span style="flex:1;">${message}</span>
        `;
        
        toast.style.boxShadow = `0 10px 30px -10px ${glowColor}`;

        container.appendChild(toast);
        
        // Premium animation entry
        requestAnimationFrame(() => {
            toast.style.transform = 'translateY(0) scale(1)';
            toast.style.opacity = '1';
        });

        setTimeout(() => {
            toast.style.transform = 'translateY(20px) scale(0.9)';
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 400);
        }, 4000);
    },
    generateId: () => Math.random().toString(36).substr(2, 9).toUpperCase(),
    getTimeLeftDisplay: (ms) => {
        if (ms <= 0) return "Calculating...";
        const days = Math.floor(ms / (1000 * 60 * 60 * 24));
        const hours = Math.floor((ms % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
        
        if (days > 0) return `${days}d ${hours}h ${minutes}m`;
        return `${hours}h ${minutes}m`;
    }
};
