let appData = JSON.parse(localStorage.getItem('tradingAppData_Mi Segunda Pagina')) || {
    activeProfileId: 'default',
    profiles: { 'default': { name: 'Cuenta Principal', size: 50000, trades: {} } }
};

let myChart = null;
let mySymbolChart = null;
let currentEditDate = null;

const getActiveProfile = () => appData.profiles[appData.activeProfileId];
const getTrades = () => getActiveProfile().trades;

document.addEventListener('DOMContentLoaded', () => {
    initSelectors();
    refreshProfileList();
    loadActiveProfile();
});

function initSelectors() {
    const mSel = document.getElementById('month-select');
    const ySel = document.getElementById('year-select');
    const months = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    mSel.innerHTML = '';
    months.forEach((m, i) => mSel.innerHTML += `<option value="${i}">${m}</option>`);
    ySel.innerHTML = '';
    for(let i=2024; i<=2026; i++) ySel.innerHTML += `<option value="${i}">${i}</option>`;
    const h = new Date();
    mSel.value = h.getMonth();
    ySel.value = h.getFullYear();
}

function loadActiveProfile() {
    const p = getActiveProfile();
    document.getElementById('active-profile-name').innerText = `${p.name} ($${p.size.toLocaleString()})`;
    document.getElementById('profile-select').value = appData.activeProfileId;
    updateDashboard();
    renderCalendar();
}

function showSection(id) { 
    document.querySelectorAll('.content-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`section-${id}`).classList.remove('hidden');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById(`nav-${id}`).classList.add('active');
}

function updateDashboard() {
    const p = getActiveProfile();
    const init = parseFloat(p.size) || 50000;
    const trades = getTrades();
    const sorted = Object.keys(trades).sort();

    // LÓGICA DE DRAWDOWN PERSONALIZADA
    let ddAmt = 2000;
    if (init === 25000) ddAmt = 1000;
    else if (init === 50000) ddAmt = 2000;
    else if (init === 100000) ddAmt = 3000;
    else if (init === 150000) ddAmt = 4000;
    else ddAmt = init * 0.03;

    let bal = init, peak = init, pnl = 0, wins = 0;
    let curDD = init - ddAmt;

    const symbolData = { 'MNQ': {pnl:0, wins:0, total:0}, 'NQ': {pnl:0, wins:0, total:0}, 'MES': {pnl:0, wins:0, total:0}, 'ES': {pnl:0, wins:0, total:0}, 'MGC': {pnl:0, wins:0, total:0}, 'GC': {pnl:0, wins:0, total:0} };
    let bData = [init], dData = [curDD], labs = ['Inic'];

    sorted.forEach(d => {
        const v = parseFloat(trades[d].pnl) || 0;
        const sym = trades[d].simbolo;
        const estado = trades[d].estado;
        
        bal += v; pnl += v;
        if(estado === 'TP') wins++;
        if(bal > peak) { peak = bal; curDD = Math.min(init, peak - ddAmt); }
        bData.push(bal); dData.push(curDD); labs.push(d.split('-').slice(1).join('/'));

        if (symbolData[sym]) {
            symbolData[sym].pnl += v;
            symbolData[sym].total += 1;
            if(estado === 'TP') symbolData[sym].wins += 1;
        }
    });

    const brecha = bal - curDD;
    const alertBox = document.getElementById('danger-alert');
    const balanceText = document.getElementById('kpi-balance');
    
    if (brecha <= 500 && brecha > 0) {
        alertBox.classList.remove('hidden');
        balanceText.classList.add('text-red-500', 'animate-pulse');
    } else if (brecha <= 0) {
        alertBox.classList.remove('hidden');
        alertBox.innerHTML = '<span class="bg-red-700 text-white text-[7px] font-black px-2 py-0.5 rounded-full uppercase italic">MLL TOCADO</span>';
    } else {
        alertBox.classList.add('hidden');
        balanceText.classList.remove('text-red-500', 'animate-pulse');
    }

    document.getElementById('kpi-balance').innerText = `$${bal.toLocaleString()}`;
    document.getElementById('kpi-mll').innerText = `$${curDD.toLocaleString()}`;
    document.getElementById('kpi-pnl').innerText = `${pnl>=0?'+':''}$${pnl.toLocaleString()}`;
    document.getElementById('kpi-pnl').className = `text-2xl font-black ${pnl>=0?'text-emerald-400':'text-red-500'}`;
    document.getElementById('kpi-days').innerText = sorted.length;

    let star = "-", bestWR = 0;
    Object.keys(symbolData).forEach(s => {
        if(symbolData[s].total > 0) {
            const wrS = (symbolData[s].wins/symbolData[s].total)*100;
            if(wrS > bestWR) { bestWR = wrS; star = s; }
        }
    });
    document.getElementById('kpi-star-symbol').innerText = star;
    document.getElementById('kpi-star-wr').innerText = `${bestWR.toFixed(0)}% WR`;

    const wrG = sorted.length ? (wins/sorted.length*100).toFixed(1) : 0;
    document.getElementById('dial-winrate-text').innerText = `${wrG}%`;
    document.getElementById('dial-winrate-circle').style.strokeDashoffset = 125.6 - (125.6*wrG/100);

    const target = init + (init * 0.06);
    document.getElementById('stat-drawdown').innerText = `$${Math.max(0, bal - curDD).toLocaleString()}`;
    document.getElementById('stat-balance').innerText = `$${bal.toLocaleString()}`;
    document.getElementById('stat-remaining').innerText = `$${Math.max(0, target-bal).toLocaleString()}`;
    const progress = ((bal - (init-ddAmt)) / (target - (init-ddAmt))) * 100;
    document.getElementById('target-progress-bar').style.width = `${Math.min(100, Math.max(0, progress))}%`;

    renderChart(labs, bData, dData);
    renderSymbolChart(symbolData);
    updateSymbolTable(symbolData);
}

function renderChart(l, b, d) {
    const ctx = document.getElementById('balanceChart').getContext('2d');
    if (myChart) myChart.destroy();
    myChart = new Chart(ctx, {
        type: 'line',
        data: { labels: l, datasets: [ { label: 'Balance', data: b, borderColor: '#22d3ee', fill: true, tension: 0.4, borderWidth: 3, pointRadius: 0 }, { label: 'Drawdown', data: d, borderColor: '#ef4444', borderDash: [5,5], tension: 0, borderWidth: 2, pointRadius: 0 } ] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { display: false }, y: { grid: { color: 'rgba(255,255,255,0.05)' } } } }
    });
}

function renderSymbolChart(data) {
    const ctx = document.getElementById('symbolChart').getContext('2d');
    if (mySymbolChart) mySymbolChart.destroy();
    const lbls = Object.keys(data), vals = lbls.map(l => data[l].pnl);
    mySymbolChart = new Chart(ctx, {
        type: 'bar',
        data: { labels: lbls, datasets: [{ data: vals, backgroundColor: vals.map(v => v >= 0 ? 'rgba(34, 211, 238, 0.2)' : 'rgba(239, 68, 68, 0.2)'), borderColor: vals.map(v => v >= 0 ? '#22d3ee' : '#ef4444'), borderWidth: 2, borderRadius: 5 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } } }
    });
}

function updateSymbolTable(data) {
    const tbody = document.getElementById('symbol-stats-body');
    tbody.innerHTML = '';
    Object.keys(data).forEach(sym => {
        const s = data[sym];
        if (s.total > 0) {
            const wr = ((s.wins/s.total)*100).toFixed(1), avg = (s.pnl/s.total).toFixed(0);
            tbody.innerHTML += `<tr class="border-b border-slate-800/50 hover:bg-white/5"><td class="py-4 text-white">${sym}</td><td class="py-4 text-slate-400">${s.total}</td><td class="py-4 ${wr>=50?'text-emerald-400':'text-red-400'}">${wr}%</td><td class="py-4 ${s.pnl>=0?'text-emerald-400':'text-red-400'}">$${s.pnl.toLocaleString()}</td><td class="py-4 text-slate-500 italic">$${avg}</td></tr>`;
        }
    });
}

function renderCalendar() {
    const m = parseInt(document.getElementById('month-select').value), y = parseInt(document.getElementById('year-select').value);
    const body = document.getElementById('calendar-body');
    body.innerHTML = '';
    const days = new Date(y, m+1, 0).getDate(), first = new Date(y, m, 1).getDay();
    let day = 1, weeklyTotal = 0, monthlyTotal = 0, monthTradesCount = 0;

    for (let i = 0; i < 42; i++) {
        const div = document.createElement('div');
        if ((i + 1) % 7 === 0) {
            div.className = 'weekly-summary-card';
            div.innerHTML = `<div class="text-[8px] font-bold text-cyan-500 uppercase">Semana</div><div class="text-sm font-black ${weeklyTotal >= 0 ? 'text-emerald-400' : 'text-red-500'}">$${weeklyTotal.toLocaleString()}</div>`;
            weeklyTotal = 0;
        } else if (i >= first && day <= days) {
            const date = `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
            const t = getTrades()[date];
            if(t) {
                const val = parseFloat(t.pnl) || 0;
                weeklyTotal += val; monthlyTotal += val;
                monthTradesCount += (parseInt(t.numTrades) || 1);
            }
            div.className = `calendar-day ${t ? (t.estado==='TP'?'day-tp':'day-sl') : ''}`;
            div.innerHTML = `<div class="day-number">${day}</div>${t ? `<div class="day-pnl-main ${t.estado==='TP'?'text-emerald-400':'text-red-500'}">$${t.pnl}</div><div class="day-info-footer">${t.simbolo}</div>` : ''}`;
            div.onclick = () => { currentEditDate = date; abrirModal(date); };
            day++;
        } else { div.className = 'opacity-0 pointer-events-none'; }
        if (i < 35 || (i >= 35 && day <= days + (7 - (days+first)%7))) body.appendChild(div);
    }
    const totEl = document.getElementById('month-total-pnl'), trdEl = document.getElementById('month-total-trades');
    totEl.innerText = `${monthlyTotal>=0?'+':''}$${monthlyTotal.toLocaleString()}`;
    totEl.className = `text-2xl font-black ${monthlyTotal>=0?'text-emerald-400':'text-red-500'}`;
    trdEl.innerText = `${monthTradesCount} ${monthTradesCount===1?'Trade ejecutado':'Trades ejecutados'}`;
}

function clearCurrentMonth() {
    const m = parseInt(document.getElementById('month-select').value), y = parseInt(document.getElementById('year-select').value);
    const months = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    if (confirm(`¿Borrar todos los trades de ${months[m]} ${y}?`) && confirm("Esta acción no se puede deshacer.")) {
        const trades = getTrades(), prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
        Object.keys(trades).forEach(date => { if (date.startsWith(prefix)) delete trades[date]; });
        save(); renderCalendar(); updateDashboard();
    }
}

function abrirModal(d) {
    const t = getTrades()[d] || { pnl: '', estado: 'TP', simbolo: 'MNQ', numTrades: 1, nota: '' };
    document.getElementById('trade-pnl').value = t.pnl;
    document.getElementById('trade-estado').value = t.estado;
    document.getElementById('trade-simbolo').value = t.simbolo;
    document.getElementById('trade-num-trades').value = t.numTrades;
    document.getElementById('trade-nota').value = t.nota || '';
    document.getElementById('modal-editor').classList.remove('hidden');
}

function guardarCambios() {
    const pnl = parseFloat(document.getElementById('trade-pnl').value);
    if(!isNaN(pnl)) {
        getTrades()[currentEditDate] = { pnl, estado: document.getElementById('trade-estado').value, simbolo: document.getElementById('trade-simbolo').value, numTrades: document.getElementById('trade-num-trades').value, nota: document.getElementById('trade-nota').value };
        save(); cerrarModal(); loadActiveProfile();
    }
}

function save() { localStorage.setItem('tradingAppData_Mi Segunda Pagina', JSON.stringify(appData)); }
function switchProfile(id) { appData.activeProfileId = id; save(); loadActiveProfile(); }
function refreshProfileList() {
    const s = document.getElementById('profile-select'); s.innerHTML = '';
    Object.keys(appData.profiles).forEach(id => s.innerHTML += `<option value="${id}">${appData.profiles[id].name}</option>`);
}
function openProfileManager() { document.getElementById('modal-profiles').classList.remove('hidden'); }
function cerrarModal() { document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); }
function createNewProfile() {
    const name = document.getElementById('new-profile-name').value, size = parseInt(document.getElementById('new-profile-size').value);
    if(name && size) {
        const id = 'p' + Date.now(); appData.profiles[id] = { name, size, trades: {} };
        appData.activeProfileId = id; save(); refreshProfileList(); loadActiveProfile(); cerrarModal();
    }
}
function saveProfileEdits() {
    const n = document.getElementById('edit-profile-name').value, s = parseInt(document.getElementById('edit-profile-size').value);
    if(n && s) { appData.profiles[appData.activeProfileId].name = n; appData.profiles[appData.activeProfileId].size = s; save(); refreshProfileList(); loadActiveProfile(); cerrarModal(); }
}
function openEditProfile() {
    const p = getActiveProfile(); document.getElementById('edit-profile-name').value = p.name;
    document.getElementById('edit-profile-size').value = p.size; document.getElementById('modal-edit-profile').classList.remove('hidden');
}
function deleteCurrentProfile() {
    if(Object.keys(appData.profiles).length > 1) {
        if(confirm(`¿Eliminar cuenta?`)) { delete appData.profiles[appData.activeProfileId]; appData.activeProfileId = Object.keys(appData.profiles)[0]; save(); location.reload(); }
    } else { alert("No puedes borrar tu única cuenta."); }
}
function eliminarDia() { delete getTrades()[currentEditDate]; save(); cerrarModal(); loadActiveProfile(); }
function exportarExcel() {
    const t = getTrades(), data = Object.keys(t).sort().map(f => ({ Fecha: f, P_L: t[f].pnl, Estado: t[f].estado, Simbolo: t[f].simbolo, Nota: t[f].nota }));
    const ws = XLSX.utils.json_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Trades"); XLSX.writeFile(wb, "Reporte_Trading.xlsx");
}