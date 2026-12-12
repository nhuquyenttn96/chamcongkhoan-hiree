/**
 * CHẤM CÔNG ĐỘI KHOÁN - FULLSTACK FRONTEND CONTROLLER
 * Phiên bản: 2026.11.27_ver1.0
 */

// State toàn cục của ứng dụng
const state = {
  settings: {},
  teams: [],
  attendance: [],
  advances: [],
  selectedDate: getTodayString(),
  selectedMonth: getCurrentMonthString(),
  reportMode: 'ALL', // 'ALL' (Toàn công trình), 'RANGE' (Từ ngày -> Đến ngày), 'MONTH' (Theo Tháng)
  reportStartDate: '',
  reportEndDate: '',
  currentTab: 'tab-quick'
};

// Định dạng tiền tệ VNĐ
function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + ' đ';
}

// Tính thành tiền đồng bộ theo đơn giá mới nhất của đội (ưu tiên đơn giá riêng từng thợ nếu chấm chi tiết)
function getRecordTotalAmount(rec, team) {
  if (!rec) return 0;
  const t = team || state.teams.find(x => x.id === rec.teamId);
  const otMultiplier = Number(state.settings && state.settings.defaultOtMultiplier) || 1.5;
  const teamRate = t ? (Number(t.defaultRate) || 0) : (Number(rec.rate) || 0);

  if (rec.type === 'DETAIL' && Array.isArray(rec.workerRecords) && rec.workerRecords.length > 0) {
    return rec.workerRecords.reduce((sum, wRec) => {
      const worker = t && Array.isArray(t.workers) ? t.workers.find(w => w.id === wRec.workerId) : null;
      const hasCustomRate = worker && worker.rate !== undefined && worker.rate !== null && worker.rate !== '' && Number(worker.rate) > 0;
      const effectiveRate = hasCustomRate ? Number(worker.rate) : (teamRate > 0 ? teamRate : (Number(wRec.rate) || 0));
      const wDay = Number(wRec.workDay) || 0;
      const wOt = Number(wRec.otHours) || 0;
      return sum + Math.round((wDay + (wOt / 8) * otMultiplier) * effectiveRate);
    }, 0);
  }

  const days = Number(rec.totalWorkDays) || 0;
  const ot = Number(rec.otHours) || 0;
  const effectiveRate = teamRate > 0 ? teamRate : (Number(rec.rate) || 0);
  return Math.round((days + (ot / 8) * otMultiplier) * effectiveRate);
}

// Định dạng ngày hiển thị DD/MM/YYYY
function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

// Lấy chuỗi ngày hôm nay YYYY-MM-DD
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Lấy chuỗi tháng hiện tại YYYY-MM
function getCurrentMonthString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

// Khởi chạy khi DOM sẵn sàng
document.addEventListener('DOMContentLoaded', () => {
  initDateControls();
  initReportControls();
  initTabs();
  initModals();
  fetchInitialData();
  checkOnlineStatus();
  // Định kỳ cập nhật trạng thái online nếu chưa sẵn sàng
  const onlineTimer = setInterval(async () => {
    await checkOnlineStatus();
    const urlInput = document.getElementById('inputPublicUrl');
    if (urlInput && urlInput.value && urlInput.value.includes('trycloudflare.com')) {
      clearInterval(onlineTimer);
    }
  }, 3000);
});

// Khởi tạo các bộ chọn ngày ở Header
function initDateControls() {
  const dateInput = document.getElementById('selectedDate');
  dateInput.value = state.selectedDate;

  dateInput.addEventListener('change', (e) => {
    state.selectedDate = e.target.value;
    updateDateDisplay();
    renderQuickAttendance();
    syncDetailTabDate();
  });

  document.getElementById('btnToday').addEventListener('click', () => {
    state.selectedDate = getTodayString();
    dateInput.value = state.selectedDate;
    updateDateDisplay();
    renderQuickAttendance();
    syncDetailTabDate();
  });

  document.getElementById('btnPrevDay').addEventListener('click', () => {
    changeSelectedDate(-1);
  });

  document.getElementById('btnNextDay').addEventListener('click', () => {
    changeSelectedDate(1);
  });

  updateDateDisplay();
}

function changeSelectedDate(offsetDays) {
  const d = new Date(state.selectedDate);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  state.selectedDate = `${year}-${month}-${day}`;
  document.getElementById('selectedDate').value = state.selectedDate;
  updateDateDisplay();
  renderQuickAttendance();
  syncDetailTabDate();
}

function updateDateDisplay() {
  const disp = document.getElementById('displayQuickDate');
  if (disp) {
    disp.textContent = formatDateDisplay(state.selectedDate);
  }
}

function syncDetailTabDate() {
  const detailDateInput = document.getElementById('detailSelectDate');
  if (detailDateInput) {
    detailDateInput.value = state.selectedDate;
  }
}

// Điều hướng Tab
function initTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      switchTab(targetTab);
    });
  });
}

function switchTab(tabId) {
  state.currentTab = tabId;

  // Cập nhật style nút tab
  document.querySelectorAll('.tab-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === tabId) {
      btn.classList.add('active-tab', 'bg-blue-600', 'text-white');
      btn.classList.remove('text-slate-600');
    } else {
      btn.classList.remove('active-tab', 'bg-blue-600', 'text-white');
      btn.classList.add('text-slate-600');
    }
  });

  // Hiển thị section tab tương ứng
  document.querySelectorAll('.tab-content').forEach(section => {
    if (section.id === tabId) {
      section.classList.remove('hidden');
      section.classList.add('block');
    } else {
      section.classList.add('hidden');
      section.classList.remove('block');
    }
  });

  // Refresh dữ liệu theo tab
  if (tabId === 'tab-quick') {
    renderQuickAttendance();
  } else if (tabId === 'tab-detail') {
    renderDetailAttendanceView();
  } else if (tabId === 'tab-reports') {
    renderReportsView();
  } else if (tabId === 'tab-advances') {
    renderAdvancesTable();
  } else if (tabId === 'tab-teams') {
    renderTeamsConfig();
  }

  // Refresh icons
  if (window.lucide) {
    lucide.createIcons();
  }
}

// Tự động lưu bản sao lưu vào bộ nhớ trình duyệt điện thoại/máy tính
function saveLocalBackup() {
  try {
    const backupObj = {
      settings: state.settings,
      teams: state.teams,
      attendance: state.attendance,
      advances: state.advances,
      savedAt: new Date().toISOString()
    };
    localStorage.setItem('hiree_chamcong_backup_v1', JSON.stringify(backupObj));
  } catch (e) {
    console.warn('Không thể ghi vào LocalStorage:', e);
  }
}

// Tải dữ liệu ban đầu từ Backend kết hợp cơ chế Tự Phục Hồi Đa Tầng (LocalStorage Shield)
async function fetchInitialData() {
  try {
    const res = await fetch('/api/data');
    const json = await res.json();
    if (json.success && json.data) {
      let serverData = json.data;

      // KIỂM TRA LOCALSTORAGE CỨU HỘ:
      // Nếu máy chủ Cloud vừa restart và rỗng số liệu, nhưng điện thoại người dùng đã có đủ dữ liệu
      try {
        const localRaw = localStorage.getItem('hiree_chamcong_backup_v1');
        if (localRaw) {
          const localObj = JSON.parse(localRaw);
          const localAttCount = (localObj.attendance || []).length;
          const serverAttCount = (serverData.attendance || []).length;

          if (localAttCount > serverAttCount) {
            console.warn(`[Shield] LocalStorage có ${localAttCount} bản ghi > Server ${serverAttCount}. Đang tự động nạp lại lên Cloud...`);
            showToast(`Đang tự động phục hồi ${localAttCount} ngày công từ máy của bạn lên Cloud...`, 'info');
            await fetch('/api/backup/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(localObj)
            });
            serverData = localObj;
          }
        }
      } catch (shieldErr) {
        console.warn('Lỗi kiểm tra Shield:', shieldErr);
      }

      state.settings = serverData.settings || {};
      state.teams = serverData.teams || [];
      state.attendance = serverData.attendance || [];
      state.advances = serverData.advances || [];

      // Cập nhật bản sao lưu cục bộ mới nhất
      saveLocalBackup();

      // Hiển thị thông tin dự án
      if (state.settings.projectName) {
        document.getElementById('topProjectName').textContent = `${state.settings.projectName} • Quản lý công nhật & đội khoán`;
        document.getElementById('settingProjectName').value = state.settings.projectName;
      }
      if (state.settings.companyName) {
        document.getElementById('settingCompanyName').value = state.settings.companyName;
      }
      if (state.settings.defaultOtMultiplier) {
        document.getElementById('settingOtMultiplier').value = state.settings.defaultOtMultiplier;
      }

      // Populate dropdowns
      populateTeamDropdowns();

      // Render tab mặc định
      renderQuickAttendance();
    }
  } catch (err) {
    console.error('Không thể nạp dữ liệu:', err);
    showToast('Không thể kết nối đến máy chủ', 'error');
  }
}

// Điền danh sách đội vào các dropdown
function populateTeamDropdowns() {
  const detailSelect = document.getElementById('detailSelectTeam');
  const reportSelect = document.getElementById('reportFilterTeam');
  const advanceSelect = document.getElementById('advanceModalTeamId');

  if (detailSelect) {
    detailSelect.innerHTML = state.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  }

  if (reportSelect) {
    reportSelect.innerHTML = `<option value="ALL">-- Tất cả các đội khoán (${state.teams.length} đội) --</option>` +
      state.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  }

  if (advanceSelect) {
    advanceSelect.innerHTML = state.teams.map(t => `<option value="${t.id}">${t.name} (${t.leader || 'Chưa rõ đại diện'})</option>`).join('');
  }
}

// ========================================================
// TAB 1: CHẤM NHANH (CHẤM TỔNG THEO ĐỘI)
// ========================================================

function renderQuickAttendance() {
  const container = document.getElementById('quickAttendanceList');
  if (!container) return;

  const searchQuery = (document.getElementById('quickSearchTeam')?.value || '').toLowerCase().trim();
  const filteredTeams = state.teams.filter(t => t.name.toLowerCase().includes(searchQuery) || (t.leader && t.leader.toLowerCase().includes(searchQuery)));

  // Thống kê sơ bộ ngày đang chọn
  let markedCount = 0;
  let totalDaysToday = 0;
  let totalCostToday = 0;

  state.teams.forEach(t => {
    const rec = state.attendance.find(a => a.date === state.selectedDate && a.teamId === t.id);
    if (rec && (rec.totalWorkDays > 0 || rec.otHours > 0)) {
      markedCount++;
      totalDaysToday += rec.totalWorkDays;
      totalCostToday += getRecordTotalAmount(rec, t);
    }
  });

  document.getElementById('statTotalTeams').textContent = state.teams.length;
  document.getElementById('statMarkedTeams').textContent = `${markedCount} / ${state.teams.length}`;
  document.getElementById('statTodayWorkDays').textContent = `${totalDaysToday} công`;
  document.getElementById('statTodayCost').textContent = formatMoney(totalCostToday);
  document.getElementById('badgeQuickCount').textContent = markedCount;

  if (filteredTeams.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
        <i data-lucide="alert-circle" class="w-8 h-8 mx-auto mb-2 text-slate-300"></i>
        <p class="text-sm font-semibold">Chưa có đội khoán nào hoặc không tìm thấy kết quả.</p>
        <button onclick="switchTab('tab-teams')" class="mt-3 text-xs bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg font-bold hover:bg-blue-100">
          + Thêm đội khoán mới ngay
        </button>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  container.innerHTML = filteredTeams.map(team => {
    const rec = state.attendance.find(a => a.date === state.selectedDate && a.teamId === team.id);
    const hasRecord = !!rec;
    const workDays = hasRecord ? rec.totalWorkDays : 0;
    const otHours = hasRecord ? (rec.otHours || 0) : 0;
    const taskCat = hasRecord ? (rec.taskCategory || '') : '';
    const note = hasRecord ? (rec.note || '') : '';
    const isDetailMode = hasRecord && rec.type === 'DETAIL';

    return `
      <div class="quick-team-card bg-white rounded-xl border ${hasRecord && workDays > 0 ? 'border-emerald-300 ring-1 ring-emerald-400/30' : 'border-slate-200'} shadow-sm hover:shadow transition overflow-hidden flex flex-col justify-between" data-team-id="${team.id}">
        <!-- Card Header -->
        <div class="p-3.5 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="font-bold text-slate-800 text-sm md:text-base leading-tight">${team.name}</h3>
              ${isDetailMode ? `<span class="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-1.5 py-0.5 rounded">Chi tiết thợ</span>` : ''}
            </div>
            <p class="text-[11px] text-slate-500 mt-0.5">
              ${team.leader ? `Đội trưởng: <b>${team.leader}</b>` : ''} 
              ${team.phone ? `• SĐT: ${team.phone}` : ''}
            </p>
          </div>
          <span class="text-xs font-bold px-2 py-0.5 rounded-full ${hasRecord && workDays > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">
            ${hasRecord && workDays > 0 ? `${workDays} công` : 'Chưa chấm'}
          </span>
        </div>

        <!-- Card Body: Nhập liệu công -->
        <div class="p-4 space-y-3.5 flex-1">
          <!-- Hàng 1: Tổng số công với nút bấm nhanh -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs font-bold text-slate-700 flex items-center gap-1">
                <i data-lucide="calculator" class="w-3.5 h-3.5 text-blue-600"></i>
                Tổng số công hôm nay:
              </label>
              <span class="text-[11px] text-slate-400">Đơn giá: ${formatMoney(team.defaultRate)}</span>
            </div>

            <div class="flex items-center gap-1.5">
              <button type="button" onclick="adjustQuickWorkDays('${team.id}', -1)" class="quick-counter-btn w-9 h-9 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-sm border border-slate-200 active:scale-95 transition">-1</button>
              <button type="button" onclick="adjustQuickWorkDays('${team.id}', -0.5)" class="quick-counter-btn w-9 h-9 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 active:scale-95 transition">-0.5</button>
              
              <input type="number" step="0.5" min="0" id="quick_days_${team.id}" value="${workDays}" 
                class="flex-1 text-center font-extrabold text-lg text-blue-700 bg-blue-50/50 border border-blue-200 rounded-lg py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500">
              
              <button type="button" onclick="adjustQuickWorkDays('${team.id}', 0.5)" class="quick-counter-btn w-9 h-9 flex items-center justify-center rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs border border-blue-200 active:scale-95 transition">+0.5</button>
              <button type="button" onclick="adjustQuickWorkDays('${team.id}', 1)" class="quick-counter-btn w-9 h-9 flex items-center justify-center rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm border border-blue-600 active:scale-95 transition">+1</button>
            </div>
          </div>

          <!-- Hàng 2: Tăng ca OT & Hạng mục -->
          <div class="grid grid-cols-3 gap-2">
            <div class="col-span-1">
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Tăng ca (h):</label>
              <input type="number" step="0.5" min="0" id="quick_ot_${team.id}" value="${otHours}" 
                placeholder="0" class="w-full text-center text-xs font-bold text-amber-700 bg-slate-50 border border-slate-200 rounded-lg py-1.5 focus:outline-none focus:ring-1 focus:ring-amber-500">
            </div>
            <div class="col-span-2">
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Vị trí / Hạng mục:</label>
              <input type="text" id="quick_cat_${team.id}" value="${escapeHtml(taskCat)}" 
                placeholder="VD: Cốt thép sàn T2..." class="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500">
            </div>
          </div>

          <!-- Ghi chú nhanh -->
          <div>
            <input type="text" id="quick_note_${team.id}" value="${escapeHtml(note)}" 
              placeholder="Ghi chú thêm (vd: 5 thợ chính, 1 thợ phụ)..." class="w-full text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500">
          </div>
        </div>

        <!-- Card Footer Actions -->
        <div class="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
          <button type="button" onclick="goToDetailAttendance('${team.id}')" class="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 hover:underline">
            <i data-lucide="users" class="w-3.5 h-3.5"></i>
            <span>Chấm thợ (${team.workers ? team.workers.length : 0})</span>
          </button>

          <div class="flex items-center gap-2">
            ${hasRecord && (workDays > 0 || otHours > 0) ? `
              <button type="button" onclick="deleteQuickAttendance('${team.id}')" title="Xóa bỏ ngày công này nếu chấm nhầm" class="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold px-2.5 py-1.5 rounded-lg text-xs border border-rose-200 transition active:scale-95">
                <i data-lucide="trash-2" class="w-3.5 h-3.5 text-rose-600"></i>
                <span>Xóa Công</span>
              </button>
            ` : ''}

            <button type="button" onclick="saveSingleQuickAttendance('${team.id}')" class="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition active:scale-95">
              <i data-lucide="check" class="w-3.5 h-3.5"></i>
              <span>Lưu Đội Này</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

function adjustQuickWorkDays(teamId, delta) {
  const input = document.getElementById(`quick_days_${teamId}`);
  if (input) {
    let current = parseFloat(input.value) || 0;
    current = Math.max(0, Math.round((current + delta) * 10) / 10);
    input.value = current;
  }
}

// Lưu 1 đội duy nhất từ Tab Chấm Nhanh
async function saveSingleQuickAttendance(teamId) {
  const workDays = parseFloat(document.getElementById(`quick_days_${teamId}`)?.value) || 0;
  const otHours = parseFloat(document.getElementById(`quick_ot_${teamId}`)?.value) || 0;
  const taskCategory = document.getElementById(`quick_cat_${teamId}`)?.value || '';
  const note = document.getElementById(`quick_note_${teamId}`)?.value || '';

  const item = {
    teamId,
    totalWorkDays: workDays,
    otHours,
    taskCategory,
    note
  };

  try {
    const res = await fetch('/api/attendance/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: state.selectedDate,
        items: [item]
      })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Đã lưu chấm công thành công!', 'success');
      await refreshData();
    } else {
      showToast(result.message || 'Lỗi khi lưu', 'error');
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi kết nối máy chủ', 'error');
  }
}

// Xóa bản ghi chấm công của đội trong ngày đang chọn
async function deleteQuickAttendance(teamId) {
  const team = state.teams.find(t => t.id === teamId);
  const teamName = team ? team.name : 'đội này';
  const rec = state.attendance.find(a => a.date === state.selectedDate && a.teamId === teamId);

  if (!confirm(`Bạn có chắc chắn muốn XÓA BỎ công ngày ${formatDateDisplay(state.selectedDate)} của "${teamName}"?`)) {
    return;
  }

  try {
    if (rec && rec.id) {
      const res = await fetch(`/api/attendance/${rec.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        showToast(`Đã xóa công ngày ${formatDateDisplay(state.selectedDate)} của ${teamName}`, 'success');
      }
    } else {
      await fetch('/api/attendance/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: state.selectedDate,
          items: [{ teamId, totalWorkDays: 0, otHours: 0, taskCategory: '', note: '' }]
        })
      });
      showToast(`Đã xóa công ngày ${formatDateDisplay(state.selectedDate)} của ${teamName}`, 'success');
    }

    // Reset giao diện trên thẻ
    const daysInput = document.getElementById(`quick_days_${teamId}`);
    const otInput = document.getElementById(`quick_ot_${teamId}`);
    const catInput = document.getElementById(`quick_cat_${teamId}`);
    const noteInput = document.getElementById(`quick_note_${teamId}`);
    if (daysInput) daysInput.value = 0;
    if (otInput) otInput.value = 0;
    if (catInput) catInput.value = '';
    if (noteInput) noteInput.value = '';

    await refreshData();
    renderQuickAttendance();
  } catch (err) {
    console.error('Lỗi khi xóa công:', err);
    showToast('Lỗi khi xóa công', 'error');
  }
}

// Nút Lưu Tất Cả Các Đội
document.getElementById('btnSaveAllQuick')?.addEventListener('click', async () => {
  const items = [];
  state.teams.forEach(team => {
    const inputDays = document.getElementById(`quick_days_${team.id}`);
    if (inputDays) {
      const workDays = parseFloat(inputDays.value) || 0;
      const otHours = parseFloat(document.getElementById(`quick_ot_${team.id}`)?.value) || 0;
      const taskCategory = document.getElementById(`quick_cat_${team.id}`)?.value || '';
      const note = document.getElementById(`quick_note_${team.id}`)?.value || '';

      items.push({
        teamId: team.id,
        totalWorkDays: workDays,
        otHours,
        taskCategory,
        note
      });
    }
  });

  try {
    const res = await fetch('/api/attendance/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: state.selectedDate,
        items
      })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Đã lưu chấm công cho toàn bộ các đội!', 'success');
      await refreshData();
    } else {
      showToast(result.message || 'Lỗi khi lưu', 'error');
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi mạng', 'error');
  }
});

// Tìm kiếm nhanh đội khoán
document.getElementById('quickSearchTeam')?.addEventListener('input', () => {
  renderQuickAttendance();
});

// Chuyển thẳng từ thẻ Chấm nhanh sang Tab Chấm chi tiết
function goToDetailAttendance(teamId) {
  const select = document.getElementById('detailSelectTeam');
  if (select) {
    select.value = teamId;
  }
  const dateInput = document.getElementById('detailSelectDate');
  if (dateInput) {
    dateInput.value = state.selectedDate;
  }
  switchTab('tab-detail');
}

// ========================================================
// TAB 2: CHẤM CHI TIẾT TỪNG THỢ
// ========================================================

function renderDetailAttendanceView() {
  const teamSelect = document.getElementById('detailSelectTeam');
  const dateInput = document.getElementById('detailSelectDate');
  if (!teamSelect) return;

  const selectedTeamId = teamSelect.value || (state.teams[0]?.id);
  const selectedDate = dateInput.value || state.selectedDate;
  const team = state.teams.find(t => t.id === selectedTeamId);

  if (!team) return;

  // Lấy bản ghi chấm công ngày đó nếu có
  const existingRec = state.attendance.find(a => a.date === selectedDate && a.teamId === selectedTeamId);
  const taskCategoryInput = document.getElementById('detailTaskCategory');
  if (taskCategoryInput) {
    taskCategoryInput.value = existingRec ? (existingRec.taskCategory || '') : '';
  }

  // Update Team Banner
  document.getElementById('detailBannerTeamName').textContent = team.name;
  document.getElementById('detailBannerLeader').textContent = team.leader || 'Chưa cập nhật';
  document.getElementById('detailBannerPhone').textContent = team.phone || 'Chưa có';
  document.getElementById('detailBannerRate').textContent = formatMoney(team.defaultRate) + ' / công';

  // Render Danh Sách Thợ
  const tbody = document.getElementById('detailWorkerTableBody');
  const workers = team.workers || [];

  if (workers.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" class="text-center py-10 text-slate-400">
          <p class="font-semibold text-sm">Đội này chưa có danh sách thợ.</p>
          <button onclick="openAddWorkerModal('${team.id}')" class="mt-2 text-xs bg-indigo-50 text-indigo-600 font-bold px-3 py-1.5 rounded-lg hover:bg-indigo-100">
            + Thêm thợ thành viên ngay
          </button>
        </td>
      </tr>
    `;
    recalcDetailBanner();
    return;
  }

  const otMultiplier = state.settings.defaultOtMultiplier || 1.5;

  tbody.innerHTML = workers.map((w, index) => {
    // Tìm thông tin thợ đã chấm trong ngày
    let workDay = 1.0;
    let otHours = 0;
    let note = '';

    if (existingRec && existingRec.workerRecords) {
      const wRec = existingRec.workerRecords.find(item => item.workerId === w.id);
      if (wRec) {
        workDay = wRec.workDay !== undefined ? wRec.workDay : 1.0;
        otHours = wRec.otHours || 0;
        note = wRec.note || '';
      }
    } else if (existingRec && existingRec.type === 'TOTAL') {
      workDay = 1.0;
    }

    const effectiveRate = (w.rate !== undefined && w.rate !== null && w.rate !== '' && Number(w.rate) > 0)
      ? Number(w.rate)
      : (team.defaultRate || 0);
    const hasCustomRate = (w.rate !== undefined && w.rate !== null && w.rate !== '' && Number(w.rate) > 0);

    const otInDays = (otHours / 8) * otMultiplier;
    const workerAmount = Math.round((workDay + otInDays) * effectiveRate);

    return `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100" data-worker-id="${w.id}">
        <td class="py-3 px-3 text-center font-bold text-slate-400">${index + 1}</td>
        <td class="py-3 px-3">
          <div class="font-bold text-slate-800 text-sm">${escapeHtml(w.name)}</div>
          <div class="text-[11px] text-slate-400">${w.phone ? `SĐT: ${escapeHtml(w.phone)}` : ''}</div>
        </td>
        <td class="py-3 px-3">
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full ${w.role === 'Đội trưởng' ? 'bg-amber-100 text-amber-800' : (w.role === 'Thợ chính' ? 'bg-blue-100 text-blue-800' : (w.role === 'Thợ phụ' ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-600'))}">
            ${escapeHtml(w.role || 'Thợ')}
          </span>
        </td>
        <!-- Cột Đơn Giá Riêng Của Thợ -->
        <td class="py-3 px-3 text-right">
          <span class="font-bold text-xs ${hasCustomRate ? 'text-indigo-700 bg-indigo-50 border border-indigo-200' : 'text-slate-600 bg-slate-100'} px-2 py-0.5 rounded">
            ${formatMoney(effectiveRate)}
          </span>
          ${hasCustomRate ? '<span class="block text-[10px] text-indigo-500 font-semibold">Giá riêng</span>' : '<span class="block text-[10px] text-slate-400">Giá đội</span>'}
        </td>
        <!-- Các nút chấm nhanh 1 chạm cho thợ -->
        <td class="py-3 px-3 text-center">
          <div class="inline-flex rounded-md shadow-sm" role="group">
            <button type="button" onclick="setWorkerWorkDay('${w.id}', 1.0)" class="btn-quick-worker text-xs font-bold px-2 py-1 rounded-l-md border border-slate-200 ${workDay === 1.0 ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}">
              1.0
            </button>
            <button type="button" onclick="setWorkerWorkDay('${w.id}', 0.5)" class="btn-quick-worker text-xs font-bold px-1.5 py-1 border-t border-b border-slate-200 ${workDay === 0.5 ? 'bg-amber-500 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}">
              0.5
            </button>
            <button type="button" onclick="setWorkerWorkDay('${w.id}', 0)" class="btn-quick-worker text-xs font-bold px-2 py-1 rounded-r-md border border-slate-200 ${workDay === 0 ? 'bg-rose-500 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}">
              0
            </button>
          </div>
        </td>
        <!-- Ô nhập công chính xác -->
        <td class="py-3 px-3 text-center">
          <input type="number" step="0.25" min="0" id="worker_day_${w.id}" value="${workDay}" oninput="recalcDetailBanner()" 
            class="w-16 text-center font-bold text-sm bg-slate-50 border border-slate-300 rounded-lg py-1 text-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-500">
        </td>
        <!-- Tăng ca OT -->
        <td class="py-3 px-3 text-center">
          <input type="number" step="0.5" min="0" id="worker_ot_${w.id}" value="${otHours}" oninput="recalcDetailBanner()" 
            class="w-14 text-center font-bold text-xs bg-slate-50 border border-slate-300 rounded-lg py-1 text-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-500">
        </td>
        <!-- Thành Tiền của thợ -->
        <td class="py-3 px-3 text-right">
          <span id="worker_amount_${w.id}" class="font-extrabold text-xs text-emerald-700">
            ${formatMoney(workerAmount)}
          </span>
        </td>
        <!-- Ghi chú cá nhân -->
        <td class="py-3 px-3">
          <input type="text" id="worker_note_${w.id}" value="${escapeHtml(note)}" placeholder="Lý do, hạng mục..." 
            class="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500">
        </td>
        <!-- Thao tác: Sửa lương & Xóa thợ -->
        <td class="py-3 px-3 text-center">
          <div class="flex items-center justify-center gap-1">
            <button type="button" onclick="openEditWorkerModal('${team.id}', '${w.id}')" title="Sửa lương & thông tin thợ" class="text-slate-400 hover:text-blue-600 transition p-1">
              <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" onclick="removeWorkerFromTeam('${team.id}', '${w.id}')" title="Xóa thợ khỏi đội" class="text-slate-400 hover:text-red-600 transition p-1">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  recalcDetailBanner();
  if (window.lucide) lucide.createIcons();
}

function setWorkerWorkDay(workerId, val) {
  const input = document.getElementById(`worker_day_${workerId}`);
  if (input) {
    input.value = val;
    renderDetailAttendanceView();
  }
}

function recalcDetailBanner() {
  const teamSelect = document.getElementById('detailSelectTeam');
  if (!teamSelect) return;
  const team = state.teams.find(t => t.id === teamSelect.value);
  if (!team) return;

  let totalDays = 0;
  let totalOt = 0;
  let totalAmount = 0;

  const otMultiplier = state.settings.defaultOtMultiplier || 1.5;

  (team.workers || []).forEach(w => {
    const dayInput = document.getElementById(`worker_day_${w.id}`);
    const otInput = document.getElementById(`worker_ot_${w.id}`);
    const wDay = dayInput ? (parseFloat(dayInput.value) || 0) : 0;
    const wOt = otInput ? (parseFloat(otInput.value) || 0) : 0;

    totalDays += wDay;
    totalOt += wOt;

    const effectiveRate = (w.rate !== undefined && w.rate !== null && w.rate !== '' && Number(w.rate) > 0)
      ? Number(w.rate)
      : (team.defaultRate || 0);

    const wOtInDays = (wOt / 8) * otMultiplier;
    const wAmount = Math.round((wDay + wOtInDays) * effectiveRate);
    totalAmount += wAmount;

    const wAmountEl = document.getElementById(`worker_amount_${w.id}`);
    if (wAmountEl) {
      wAmountEl.textContent = formatMoney(wAmount);
    }
  });

  document.getElementById('detailBannerTotalDays').textContent = totalDays;
  document.getElementById('detailBannerTotalOt').textContent = totalOt;
  document.getElementById('detailBannerTotalAmount').textContent = formatMoney(totalAmount);
}

// Lưu Chấm Công Chi Tiết
document.getElementById('btnSaveDetail')?.addEventListener('click', async () => {
  const teamSelect = document.getElementById('detailSelectTeam');
  const dateInput = document.getElementById('detailSelectDate');
  const taskCatInput = document.getElementById('detailTaskCategory');

  const teamId = teamSelect.value;
  const date = dateInput.value;
  const taskCategory = taskCatInput ? taskCatInput.value : '';

  const team = state.teams.find(t => t.id === teamId);
  if (!team) return;

  const workerRecords = (team.workers || []).map(w => {
    const day = parseFloat(document.getElementById(`worker_day_${w.id}`)?.value) || 0;
    const ot = parseFloat(document.getElementById(`worker_ot_${w.id}`)?.value) || 0;
    const note = document.getElementById(`worker_note_${w.id}`)?.value || '';
    const effectiveRate = (w.rate !== undefined && w.rate !== null && w.rate !== '' && Number(w.rate) > 0)
      ? Number(w.rate)
      : (team.defaultRate || 0);

    return {
      workerId: w.id,
      workerName: w.name,
      role: w.role,
      rate: effectiveRate,
      workDay: day,
      otHours: ot,
      status: day > 0 ? 'present' : 'absent',
      note
    };
  });

  try {
    const res = await fetch('/api/attendance/detail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date,
        teamId,
        workerRecords,
        taskCategory,
        rate: team.defaultRate
      })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Đã lưu chấm công chi tiết & đồng bộ tổng công!', 'success');
      await refreshData();
      renderDetailAttendanceView();
    } else {
      showToast(result.message || 'Lỗi khi lưu', 'error');
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi mạng', 'error');
  }
});

// Xóa bản ghi chấm công từ Tab Chấm Chi Tiết
document.getElementById('btnDeleteDetail')?.addEventListener('click', async () => {
  const teamSelect = document.getElementById('detailSelectTeam');
  const dateInput = document.getElementById('detailSelectDate');
  const teamId = teamSelect.value;
  const date = dateInput.value;

  const team = state.teams.find(t => t.id === teamId);
  const teamName = team ? team.name : 'đội này';
  const rec = state.attendance.find(a => a.date === date && a.teamId === teamId);

  if (!confirm(`Bạn có chắc chắn muốn XÓA BỎ công ngày ${formatDateDisplay(date)} của "${teamName}"?`)) {
    return;
  }

  try {
    if (rec && rec.id) {
      await fetch(`/api/attendance/${rec.id}`, { method: 'DELETE' });
    }
    // Đặt lại các thợ về 0 công
    (team.workers || []).forEach(w => {
      const input = document.getElementById(`worker_day_${w.id}`);
      const ot = document.getElementById(`worker_ot_${w.id}`);
      if (input) input.value = 0;
      if (ot) ot.value = 0;
    });

    showToast(`Đã xóa sạch công ngày ${formatDateDisplay(date)} của ${teamName}`, 'success');
    await refreshData();
    renderDetailAttendanceView();
  } catch (err) {
    console.error(err);
    showToast('Lỗi khi xóa công', 'error');
  }
});

// Nút Tất Cả 1 Công
document.getElementById('btnMarkAllPresent')?.addEventListener('click', () => {
  const teamSelect = document.getElementById('detailSelectTeam');
  const team = state.teams.find(t => t.id === teamSelect.value);
  if (team && team.workers) {
    team.workers.forEach(w => {
      const input = document.getElementById(`worker_day_${w.id}`);
      if (input) input.value = 1.0;
    });
    renderDetailAttendanceView();
    showToast('Đã đặt tất cả 1.0 công', 'info');
  }
});

document.getElementById('detailSelectTeam')?.addEventListener('change', renderDetailAttendanceView);
document.getElementById('detailSelectDate')?.addEventListener('change', renderDetailAttendanceView);


// ========================================================
// TAB 3: BẢNG CÔNG & XUẤT EXCEL BÁO CÁO
// ========================================================

function initReportControls() {
  document.querySelectorAll('.report-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-report-mode');
      state.reportMode = mode;
      if (mode === 'RANGE') {
        const bounds = getDataDateBounds();
        const startInput = document.getElementById('reportStartDate');
        const endInput = document.getElementById('reportEndDate');
        if (startInput && !startInput.value) {
          startInput.value = state.reportStartDate || bounds.minDate;
          state.reportStartDate = startInput.value;
        }
        if (endInput && !endInput.value) {
          endInput.value = state.reportEndDate || bounds.maxDate;
          state.reportEndDate = endInput.value;
        }
      }
      renderReportsView();
    });
  });

  document.getElementById('reportStartDate')?.addEventListener('change', (e) => {
    state.reportStartDate = e.target.value;
    renderReportsView();
  });

  document.getElementById('reportEndDate')?.addEventListener('change', (e) => {
    state.reportEndDate = e.target.value;
    renderReportsView();
  });

  document.getElementById('reportSelectMonth')?.addEventListener('change', (e) => {
    state.selectedMonth = e.target.value;
    renderReportsView();
  });

  document.getElementById('reportFilterTeam')?.addEventListener('change', renderReportsView);
}

// Tìm ngày nhỏ nhất và lớn nhất trong toàn bộ dữ liệu chấm công / tạm ứng
function getDataDateBounds() {
  const dates = [];
  (state.attendance || []).forEach(a => {
    if (a && a.date && ((a.totalWorkDays || 0) > 0 || (a.otHours || 0) > 0)) {
      dates.push(a.date);
    }
  });
  (state.advances || []).forEach(adv => {
    if (adv && adv.date) {
      dates.push(adv.date);
    }
  });
  dates.sort();
  const today = getTodayString();
  if (dates.length === 0) {
    return { minDate: today, maxDate: today, hasData: false };
  }
  return { minDate: dates[0], maxDate: dates[dates.length - 1], hasData: true };
}

// Liệt kê danh sách từng ngày YYYY-MM-DD trong khoảng [startDate, endDate]
function getDateListInRange(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];

  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const list = [];
  let guard = 0;

  while (cur <= end && guard < 366) {
    const y = cur.getFullYear();
    const m = cur.getMonth() + 1;
    const d = cur.getDate();
    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayOfWeek = cur.getDay();
    list.push({
      dateStr,
      year: y,
      month: m,
      day: d,
      dayOfWeek,
      isSunday: dayOfWeek === 0
    });
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return list;
}

// Liệt kê các tháng (YYYY-MM) nằm trong khoảng [startDate, endDate]
function getMonthsInRange(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = endDate.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const months = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 24) {
    const monthStr = String(m).padStart(2, '0');
    const yearStr = String(y);
    months.push({
      year: y,
      month: m,
      monthStr,
      yearStr,
      monthKey: `${yearStr}-${monthStr}`,
      daysInMonth: new Date(y, m, 0).getDate()
    });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    guard++;
  }
  return months;
}

// Lấy thông tin kỳ báo cáo đang chọn (dùng chung cho Tab 3, Xuất Excel, In A4 Dọc & A4 Ngang)
function getReportPeriod() {
  const mode = state.reportMode || 'ALL';
  const bounds = getDataDateBounds();

  if (mode === 'MONTH') {
    const monthInput = document.getElementById('reportSelectMonth');
    if (monthInput && !monthInput.value) {
      monthInput.value = state.selectedMonth;
    }
    const selectedMonth = (monthInput && monthInput.value) ? monthInput.value : state.selectedMonth;
    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = parseInt(yearStr);
    const month = parseInt(monthStr);
    const daysInMonth = new Date(year, month, 0).getDate();
    const startDate = `${selectedMonth}-01`;
    const endDate = `${selectedMonth}-${String(daysInMonth).padStart(2, '0')}`;

    return {
      mode: 'MONTH',
      startDate,
      endDate,
      label: `Tháng ${monthStr}/${yearStr}`,
      shortLabel: `Tháng ${monthStr}/${yearStr}`,
      kpiDaysTitle: `Tổng Công Tháng ${monthStr}/${yearStr}`,
      fileSuffix: `Thang_${selectedMonth}`,
      attendance: state.attendance.filter(a => a.date && a.date.startsWith(selectedMonth)),
      advances: state.advances.filter(adv => adv.date && adv.date.startsWith(selectedMonth)),
      dateList: getDateListInRange(startDate, endDate),
      monthsList: getMonthsInRange(startDate, endDate)
    };
  }

  if (mode === 'RANGE') {
    const startInput = document.getElementById('reportStartDate');
    const endInput = document.getElementById('reportEndDate');
    let startDate = (startInput && startInput.value) ? startInput.value : (state.reportStartDate || bounds.minDate);
    let endDate = (endInput && endInput.value) ? endInput.value : (state.reportEndDate || bounds.maxDate);

    if (startDate > endDate) {
      const tmp = startDate;
      startDate = endDate;
      endDate = tmp;
    }

    if (startInput && !startInput.value) startInput.value = startDate;
    if (endInput && !endInput.value) endInput.value = endDate;

    return {
      mode: 'RANGE',
      startDate,
      endDate,
      label: `Từ ${formatDateDisplay(startDate)} đến ${formatDateDisplay(endDate)}`,
      shortLabel: `${formatDateDisplay(startDate)} → ${formatDateDisplay(endDate)}`,
      kpiDaysTitle: `Tổng Công (${formatDateDisplay(startDate)} → ${formatDateDisplay(endDate)})`,
      fileSuffix: `${startDate}_den_${endDate}`,
      attendance: state.attendance.filter(a => a.date && a.date >= startDate && a.date <= endDate),
      advances: state.advances.filter(adv => adv.date && adv.date >= startDate && adv.date <= endDate),
      dateList: getDateListInRange(startDate, endDate),
      monthsList: getMonthsInRange(startDate, endDate)
    };
  }

  // Mặc định: ALL (Toàn công trình)
  const startDate = bounds.minDate;
  const endDate = bounds.maxDate;
  const rangeText = bounds.hasData
    ? `${formatDateDisplay(startDate)} → ${formatDateDisplay(endDate)}`
    : 'Chưa có dữ liệu';

  return {
    mode: 'ALL',
    startDate,
    endDate,
    label: bounds.hasData ? `Toàn công trình (${rangeText})` : 'Toàn công trình',
    shortLabel: rangeText,
    kpiDaysTitle: 'Tổng Công (Toàn Công Trình)',
    fileSuffix: bounds.hasData ? `Toan_Cong_Trinh_${startDate}_den_${endDate}` : 'Toan_Cong_Trinh',
    attendance: [...state.attendance],
    advances: [...state.advances],
    dateList: getDateListInRange(startDate, endDate),
    monthsList: getMonthsInRange(startDate, endDate)
  };
}

function renderReportsView() {
  const period = getReportPeriod();
  const filterTeamId = document.getElementById('reportFilterTeam')?.value || 'ALL';

  // Đồng bộ UI 3 nút chế độ xem
  document.querySelectorAll('.report-mode-btn').forEach(btn => {
    const isActive = btn.getAttribute('data-report-mode') === period.mode;
    if (isActive) {
      btn.classList.add('bg-blue-600', 'text-white', 'shadow-sm');
      btn.classList.remove('text-slate-600', 'hover:text-slate-900');
    } else {
      btn.classList.remove('bg-blue-600', 'text-white', 'shadow-sm');
      btn.classList.add('text-slate-600', 'hover:text-slate-900');
    }
  });

  document.getElementById('reportAllInfoBox')?.classList.toggle('hidden', period.mode !== 'ALL');
  document.getElementById('reportRangeBox')?.classList.toggle('hidden', period.mode !== 'RANGE');
  document.getElementById('reportMonthBox')?.classList.toggle('hidden', period.mode !== 'MONTH');

  const allRangeTextEl = document.getElementById('reportAllRangeText');
  if (allRangeTextEl) allRangeTextEl.textContent = period.shortLabel;

  const daysTitleEl = document.getElementById('reportDaysTitle');
  if (daysTitleEl) daysTitleEl.textContent = period.kpiDaysTitle;

  document.getElementById('reportMonthLabel').textContent = period.label;

  // Lọc danh sách đội
  const activeTeams = filterTeamId === 'ALL' 
    ? state.teams 
    : state.teams.filter(t => t.id === filterTeamId);

  // Tính toán KPI Tổng Hợp Kỳ
  let totalDaysAll = 0;
  let totalAmountAll = 0;
  let totalAdvanceAll = 0;

  const periodAttendance = period.attendance;
  const periodAdvances = period.advances;

  activeTeams.forEach(team => {
    const teamAtt = periodAttendance.filter(a => a.teamId === team.id);
    const teamAdv = periodAdvances.filter(adv => adv.teamId === team.id);

    teamAtt.forEach(a => {
      totalDaysAll += (a.totalWorkDays || 0);
      totalAmountAll += getRecordTotalAmount(a, team);
    });

    teamAdv.forEach(adv => {
      totalAdvanceAll += (adv.amount || 0);
    });
  });

  const totalRemainingAll = totalAmountAll - totalAdvanceAll;

  document.getElementById('reportTotalDays').textContent = `${totalDaysAll} công`;
  document.getElementById('reportTotalAmount').textContent = formatMoney(totalAmountAll);
  document.getElementById('reportTotalAdvance').textContent = formatMoney(totalAdvanceAll);
  document.getElementById('reportTotalRemaining').textContent = formatMoney(totalRemainingAll);

  // 1. RENDER MA TRẬN CHẤM CÔNG (GRID MATRIX)
  const matrixTable = document.getElementById('matrixTable');
  if (matrixTable) {
    const dateList = period.dateList;
    const isMultiMonth = period.monthsList.length > 1;

    let theadHtml = `
      <thead>
        <tr>
          <th class="sticky-col">Đội Khoán / Ngày</th>
    `;
    dateList.forEach(d => {
      const colLabel = isMultiMonth ? `${d.day}/${d.month}` : `${d.day}`;
      theadHtml += `<th class="${d.isSunday ? 'text-red-500 font-bold bg-red-50' : ''}" title="${formatDateDisplay(d.dateStr)}">${colLabel}</th>`;
    });
    theadHtml += `
          <th class="font-bold bg-blue-50 text-blue-800">Tổng Công</th>
          <th class="font-bold bg-amber-50 text-amber-800">Tổng OT</th>
          <th class="font-bold bg-emerald-50 text-emerald-800">Thành Tiền</th>
        </tr>
      </thead>
    `;

    let tbodyHtml = '<tbody>';
    activeTeams.forEach(team => {
      let teamPeriodDays = 0;
      let teamPeriodOt = 0;
      let teamPeriodAmount = 0;

      tbodyHtml += `<tr><td class="sticky-col text-slate-800">${escapeHtml(team.name)}</td>`;

      dateList.forEach(d => {
        const rec = periodAttendance.find(a => a.date === d.dateStr && a.teamId === team.id);

        if (rec && (rec.totalWorkDays > 0 || rec.otHours > 0)) {
          teamPeriodDays += rec.totalWorkDays;
          teamPeriodOt += (rec.otHours || 0);
          teamPeriodAmount += getRecordTotalAmount(rec, team);

          tbodyHtml += `
            <td class="bg-emerald-100 text-emerald-900 font-bold cursor-pointer hover:bg-emerald-200 transition" 
                title="${team.name} - Ngày ${formatDateDisplay(d.dateStr)}: ${rec.totalWorkDays} công, OT: ${rec.otHours || 0}h"
                onclick="quickEditMatrixCell('${team.id}', '${d.dateStr}')">
              ${rec.totalWorkDays}${rec.otHours ? `<span class="text-[9px] text-amber-700 block font-normal">+${rec.otHours}h</span>` : ''}
            </td>
          `;
        } else {
          tbodyHtml += `<td class="${d.isSunday ? 'bg-slate-100/60' : ''} text-slate-300 cursor-pointer hover:bg-slate-200" onclick="quickEditMatrixCell('${team.id}', '${d.dateStr}')">•</td>`;
        }
      });

      tbodyHtml += `
        <td class="font-bold text-blue-700 bg-blue-50">${teamPeriodDays}</td>
        <td class="font-bold text-amber-700 bg-amber-50">${teamPeriodOt}h</td>
        <td class="font-bold text-emerald-700 bg-emerald-50 text-right pr-2">${formatMoney(teamPeriodAmount)}</td>
      </tr>`;
    });

    tbodyHtml += '</tbody>';
    matrixTable.innerHTML = theadHtml + tbodyHtml;
  }

  // 2. RENDER BẢNG TỔNG HỢP CHI PHÍ & TẠM ỨNG
  const costTableBody = document.getElementById('reportTeamCostTableBody');
  if (costTableBody) {
    costTableBody.innerHTML = activeTeams.map(team => {
      const teamAtt = periodAttendance.filter(a => a.teamId === team.id);
      const teamAdv = periodAdvances.filter(adv => adv.teamId === team.id);

      let tDays = 0;
      let tOt = 0;
      let tAmount = 0;
      let tAdvance = 0;

      teamAtt.forEach(a => {
        tDays += (a.totalWorkDays || 0);
        tOt += (a.otHours || 0);
        tAmount += getRecordTotalAmount(a, team);
      });

      teamAdv.forEach(adv => {
        tAdvance += (adv.amount || 0);
      });

      const tRemaining = tAmount - tAdvance;

      return `
        <tr class="hover:bg-slate-50 transition border-b border-slate-100">
          <td class="py-3 px-4 font-bold text-slate-800">${escapeHtml(team.name)}</td>
          <td class="py-3 px-4 text-xs text-slate-500">${escapeHtml(team.leader || '--')} • ${team.phone || '--'}</td>
          <td class="py-3 px-4 text-right font-medium text-slate-700">${formatMoney(team.defaultRate)}</td>
          <td class="py-3 px-4 text-center font-bold text-blue-600">${tDays} công</td>
          <td class="py-3 px-4 text-center font-bold text-amber-600">${tOt}h</td>
          <td class="py-3 px-4 text-right font-bold text-slate-800">${formatMoney(tAmount)}</td>
          <td class="py-3 px-4 text-right font-bold text-amber-600">${formatMoney(tAdvance)}</td>
          <td class="py-3 px-4 text-right font-extrabold ${tRemaining > 0 ? 'text-emerald-700' : 'text-slate-600'}">${formatMoney(tRemaining)}</td>
        </tr>
      `;
    }).join('');
  }
}

function quickEditMatrixCell(teamId, dateStr) {
  state.selectedDate = dateStr;
  document.getElementById('selectedDate').value = dateStr;
  updateDateDisplay();
  switchTab('tab-quick');
}

// XUẤT EXCEL DẠNG LỊCH THÁNG (CALENDAR GRID 7 CỘT THỨ 2 -> CHỦ NHẬT ĐỎ) + TỔNG HỢP THANH TOÁN
document.getElementById('btnExportExcel')?.addEventListener('click', async () => {
  const period = getReportPeriod();
  const rawFilterTeam = document.getElementById('reportFilterTeam')?.value || 'ALL';

  const periodAttendance = period.attendance;
  const periodAdvances = period.advances;

  const isFilterAll = (!rawFilterTeam || rawFilterTeam === 'ALL');
  const targetTeams = isFilterAll ? state.teams : state.teams.filter(t => t.id === rawFilterTeam);

  // PHƯƠNG ÁN CHÍNH: EXCELJS - DẠNG LỊCH THÁNG 7 CỘT CHUẨN ĐẸP A4
  if (typeof ExcelJS !== 'undefined') {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Chấm công đội_HIREE';
      workbook.created = new Date();

      const thinBorder = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };
      const darkBorder = {
        top: { style: 'thin', color: { argb: 'FF334155' } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        bottom: { style: 'thin', color: { argb: 'FF334155' } },
        right: { style: 'thin', color: { argb: 'FF334155' } }
      };

      // ----------------------------------------------------
      // SHEET 1: LỊCH CHẤM CÔNG (ĐÚNG 7 CỘT THỨ + 1 CỘT TỔNG TUẦN = 8 CỘT)
      // ----------------------------------------------------
      const ws1 = workbook.addWorksheet('Lich_Cham_Cong', {
        pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
      });

      for (let c = 1; c <= 7; c++) {
        ws1.getColumn(c).width = 15;
      }
      ws1.getColumn(8).width = 18;

      let currentRow = 1;

      // Tiêu đề chính
      ws1.mergeCells(currentRow, 1, currentRow, 8);
      const title1 = ws1.getCell(currentRow, 1);
      title1.value = `BẢNG LỊCH CHẤM CÔNG - ${period.label.toUpperCase()}`;
      title1.font = { name: 'Times New Roman', size: 15, bold: true, color: { argb: 'FF1E3A8A' } };
      title1.alignment = { vertical: 'middle', horizontal: 'center' };
      ws1.getRow(currentRow).height = 32;
      currentRow++;

      // Tiêu đề phụ
      ws1.mergeCells(currentRow, 1, currentRow, 8);
      const title2 = ws1.getCell(currentRow, 1);
      title2.value = `Đơn vị: ${state.settings.companyName || 'Chấm công đội_HIREE'}   |   Dự án: ${state.settings.projectName || 'Chấm công đội_HIREE'}`;
      title2.font = { name: 'Times New Roman', size: 11, italic: true, color: { argb: 'FF475569' } };
      title2.alignment = { vertical: 'middle', horizontal: 'center' };
      ws1.getRow(currentRow).height = 20;
      currentRow += 2;

      // Hàm vẽ một khối Lịch Tháng cho 1 Tháng + 1 Đội (hoặc Toàn công trường)
      function renderCalendarBlock(monthInfo, team, isGrandTotal = false) {
        const { year, month, monthStr, yearStr, monthKey, daysInMonth } = monthInfo;

        ws1.mergeCells(currentRow, 1, currentRow, 8);
        const teamHeaderCell = ws1.getCell(currentRow, 1);
        if (isGrandTotal) {
          teamHeaderCell.value = `THÁNG ${monthStr}/${yearStr} — TỔNG HỢP TOÀN CÔNG TRƯỜNG (TẤT CẢ CÁC ĐỘI)`;
          teamHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
          teamHeaderCell.font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF1E40AF' } };
        } else {
          teamHeaderCell.value = `THÁNG ${monthStr}/${yearStr} — ĐỘI KHOÁN: ${team.name.toUpperCase()}   |   Đại diện: ${team.leader || '---'}   |   Đơn giá: ${(team.defaultRate || 0).toLocaleString('vi-VN')} đ/công`;
          teamHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
          teamHeaderCell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF0F172A' } };
        }
        teamHeaderCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        teamHeaderCell.border = darkBorder;
        ws1.getRow(currentRow).height = 26;
        currentRow++;

        const weekdays = ['THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY', 'CHỦ NHẬT', 'TỔNG TUẦN'];
        const headerRow = ws1.getRow(currentRow);
        headerRow.height = 26;

        weekdays.forEach((dayName, idx) => {
          const cell = headerRow.getCell(idx + 1);
          cell.value = dayName;
          cell.border = darkBorder;
          cell.alignment = { vertical: 'middle', horizontal: 'center' };

          if (idx === 6) {
            cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFDC2626' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          } else if (idx === 5) {
            cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FF475569' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
          } else if (idx === 7) {
            cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FF1E40AF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
          } else {
            cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FF1E293B' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
        });
        currentRow++;

        const firstDay = new Date(year, month - 1, 1).getDay();
        const startCol = (firstDay === 0) ? 6 : (firstDay - 1);

        let currentDayNum = 1;
        let weekIndex = 1;
        let grandBlockDays = 0;
        let grandBlockOt = 0;
        let grandBlockAmount = 0;

        while (currentDayNum <= daysInMonth) {
          const dateRow = ws1.getRow(currentRow);
          const valRow = ws1.getRow(currentRow + 1);
          dateRow.height = 18;
          valRow.height = 28;

          let weekTotalDays = 0;
          let weekTotalOt = 0;

          for (let col = 0; col < 7; col++) {
            const cellDate = dateRow.getCell(col + 1);
            const cellVal = valRow.getCell(col + 1);
            const isSunday = (col === 6);
            const isSaturday = (col === 5);

            if ((weekIndex === 1 && col < startCol) || currentDayNum > daysInMonth) {
              cellDate.value = '';
              cellVal.value = '';
              const blankFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
              cellDate.fill = blankFill;
              cellVal.fill = blankFill;
              cellDate.border = thinBorder;
              cellVal.border = thinBorder;
            } else {
              const dayStr = `${monthKey}-${String(currentDayNum).padStart(2, '0')}`;
              const inRange = (!period.startDate || dayStr >= period.startDate) && (!period.endDate || dayStr <= period.endDate);
              let dayWork = 0;
              let dayOt = 0;

              if (inRange) {
                if (team) {
                  const rec = periodAttendance.find(a => a.date === dayStr && a.teamId === team.id);
                  if (rec) {
                    dayWork = rec.totalWorkDays || 0;
                    dayOt = rec.otHours || 0;
                    grandBlockAmount += getRecordTotalAmount(rec, team);
                  }
                } else {
                  const recs = periodAttendance.filter(a => a.date === dayStr);
                  recs.forEach(r => {
                    dayWork += (r.totalWorkDays || 0);
                    dayOt += (r.otHours || 0);
                    grandBlockAmount += getRecordTotalAmount(r);
                  });
                }
              }

              weekTotalDays += dayWork;
              weekTotalOt += dayOt;
              grandBlockDays += dayWork;
              grandBlockOt += dayOt;

              cellDate.value = `Ngày ${currentDayNum}`;
              cellDate.font = { 
                name: 'Times New Roman', 
                size: 9, 
                bold: isSunday, 
                color: { argb: !inRange ? 'FFCBD5E1' : (isSunday ? 'FFDC2626' : 'FF64748B') } 
              };
              cellDate.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
              cellDate.border = { top: thinBorder.top, left: thinBorder.left, right: thinBorder.right };

              if (!inRange) {
                cellVal.value = '';
                const outFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                cellDate.fill = outFill;
                cellVal.fill = outFill;
              } else if (dayWork > 0) {
                cellVal.value = dayOt > 0 ? `${dayWork} công (+${dayOt}h OT)` : `${dayWork} công`;
                cellVal.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF1D4ED8' } };
              } else {
                cellVal.value = isSunday ? '(Nghỉ CN)' : '-';
                cellVal.font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: isSunday ? 'FFEF4444' : 'FF94A3B8' } };
              }
              cellVal.alignment = { vertical: 'middle', horizontal: 'center' };
              cellVal.border = { bottom: thinBorder.bottom, left: thinBorder.left, right: thinBorder.right };

              if (inRange) {
                if (isSunday) {
                  const sunFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
                  cellDate.fill = sunFill;
                  cellVal.fill = sunFill;
                } else if (isSaturday) {
                  const satFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                  cellDate.fill = satFill;
                  cellVal.fill = satFill;
                }
              }

              currentDayNum++;
            }
          }

          ws1.mergeCells(currentRow, 8, currentRow + 1, 8);
          const weekCell = ws1.getCell(currentRow, 8);
          weekCell.value = `${weekTotalDays} công\n${weekTotalOt > 0 ? `(${weekTotalOt}h OT)` : ''}`.trim();
          weekCell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF1E40AF' } };
          weekCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          weekCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
          weekCell.border = darkBorder;

          currentRow += 2;
          weekIndex++;
        }

        ws1.mergeCells(currentRow, 1, currentRow, 5);
        const sumLabel = ws1.getCell(currentRow, 1);
        sumLabel.value = `TỔNG CỘNG THÁNG ${monthStr}/${yearStr}:`;
        sumLabel.font = { name: 'Times New Roman', size: 11, bold: true };
        sumLabel.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
        sumLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        sumLabel.border = darkBorder;

        for (let c = 1; c <= 5; c++) {
          ws1.getCell(currentRow, c).border = darkBorder;
          ws1.getCell(currentRow, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        }

        ws1.mergeCells(currentRow, 6, currentRow, 7);
        const sumDaysCell = ws1.getCell(currentRow, 6);
        sumDaysCell.value = `${grandBlockDays} công ${grandBlockOt > 0 ? `| ${grandBlockOt}h OT` : ''}`;
        sumDaysCell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF059669' } };
        sumDaysCell.alignment = { vertical: 'middle', horizontal: 'center' };
        sumDaysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        sumDaysCell.border = darkBorder;
        ws1.getCell(currentRow, 7).border = darkBorder;

        const sumAmtCell = ws1.getCell(currentRow, 8);
        const totalCalc = team ? (grandBlockAmount || Math.round(grandBlockDays * (team.defaultRate || 0))) : grandBlockAmount;
        sumAmtCell.value = totalCalc;
        sumAmtCell.numFmt = '#,##0 "đ"';
        sumAmtCell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF059669' } };
        sumAmtCell.alignment = { vertical: 'middle', horizontal: 'right' };
        sumAmtCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        sumAmtCell.border = darkBorder;
        ws1.getRow(currentRow).height = 24;

        currentRow += 3;
      }

      // Vẽ từng tháng trong kỳ đang chọn
      period.monthsList.forEach(mInfo => {
        if (isFilterAll && targetTeams.length > 1) {
          renderCalendarBlock(mInfo, null, true);
        }
        if (targetTeams.length > 0) {
          targetTeams.forEach(t => {
            renderCalendarBlock(mInfo, t, false);
          });
        } else {
          renderCalendarBlock(mInfo, null, true);
        }
      });

      // Khối Chữ Ký Nghiệm Thu 2 Bên (Cuối Sheet 1)
      const today = new Date();
      const dateStr = `Đà Lạt, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;
      ws1.mergeCells(currentRow, 5, currentRow, 8);
      const cellSignDate = ws1.getCell(currentRow, 5);
      cellSignDate.value = dateStr;
      cellSignDate.font = { name: 'Times New Roman', size: 10, italic: true };
      cellSignDate.alignment = { vertical: 'middle', horizontal: 'center' };
      currentRow++;

      ws1.mergeCells(currentRow, 1, currentRow, 3);
      const cLeftTitle = ws1.getCell(currentRow, 1);
      cLeftTitle.value = 'ĐẠI DIỆN ĐỘI KHOÁN';
      cLeftTitle.font = { name: 'Times New Roman', size: 11, bold: true };
      cLeftTitle.alignment = { vertical: 'middle', horizontal: 'center' };

      ws1.mergeCells(currentRow, 5, currentRow, 8);
      const cRightTitle = ws1.getCell(currentRow, 5);
      cRightTitle.value = 'NGƯỜI LẬP BẢNG';
      cRightTitle.font = { name: 'Times New Roman', size: 11, bold: true };
      cRightTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      currentRow++;

      ws1.mergeCells(currentRow, 1, currentRow, 3);
      const cLeftNote = ws1.getCell(currentRow, 1);
      cLeftNote.value = '(Ký, ghi rõ họ tên)';
      cLeftNote.font = { name: 'Times New Roman', size: 9, italic: true };
      cLeftNote.alignment = { vertical: 'middle', horizontal: 'center' };

      ws1.mergeCells(currentRow, 5, currentRow, 8);
      const cRightNote = ws1.getCell(currentRow, 5);
      cRightNote.value = '(Ký, ghi rõ họ tên)';
      cRightNote.font = { name: 'Times New Roman', size: 9, italic: true };
      cRightNote.alignment = { vertical: 'middle', horizontal: 'center' };

      // ----------------------------------------------------
      // SHEET 2: BẢNG TỔNG HỢP THANH TOÁN (10 CỘT GỌN GÀNG, IN A4 VUÔNG VỨC)
      // ----------------------------------------------------
      const ws2 = workbook.addWorksheet('Tong_Hop_Thanh_Toan', {
        pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
      });

      const totalCols2 = 10;
      ws2.mergeCells(1, 1, 1, totalCols2);
      const t2Title1 = ws2.getCell(1, 1);
      t2Title1.value = `BẢNG TỔNG HỢP THANH TOÁN TIỀN KHOÁN - ${period.label.toUpperCase()}`;
      t2Title1.font = { name: 'Times New Roman', size: 15, bold: true };
      t2Title1.alignment = { vertical: 'middle', horizontal: 'center' };
      ws2.getRow(1).height = 30;

      ws2.mergeCells(2, 1, 2, totalCols2);
      const t2Title2 = ws2.getCell(2, 1);
      t2Title2.value = `Đơn vị: ${state.settings.companyName || 'Chấm công đội_HIREE'}   |   Dự án: ${state.settings.projectName || 'Chấm công đội_HIREE'}`;
      t2Title2.font = { name: 'Times New Roman', size: 11, italic: true };
      t2Title2.alignment = { vertical: 'middle', horizontal: 'center' };
      ws2.getRow(2).height = 20;

      ws2.getRow(3).height = 8;

      const headerRow2 = ws2.getRow(4);
      headerRow2.height = 28;
      const colHeaders2 = [
        'STT', 'Đội Khoán', 'Người Đại Diện', 'Số Điện Thoại', 'Đơn Giá/Công (đ)',
        'Tổng Công', 'Tổng OT (h)', 'Tổng Tiền Công (đ)', 'Đã Tạm Ứng (đ)', 'Còn Lại Phải Trả (đ)'
      ];

      colHeaders2.forEach((val, idx) => {
        const cell = headerRow2.getCell(idx + 1);
        cell.value = val;
        cell.font = { name: 'Times New Roman', size: 10, bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F7' } };
        cell.border = thinBorder;
      });

      let sRowIdx = 5;
      let sumTotDays = 0, sumTotOt = 0, sumTotAmount = 0, sumTotAdvance = 0, sumTotRemaining = 0;

      targetTeams.forEach((team, idx) => {
        const teamAtt = periodAttendance.filter(a => a.teamId === team.id);
        const teamAdv = periodAdvances.filter(adv => adv.teamId === team.id);

        let tDays = 0, tOt = 0, tAmount = 0, tAdvance = 0;
        teamAtt.forEach(a => {
          tDays += (a.totalWorkDays || 0);
          tOt += (a.otHours || 0);
          tAmount += getRecordTotalAmount(a, team);
        });
        teamAdv.forEach(adv => {
          tAdvance += (adv.amount || 0);
        });

        const tRemaining = tAmount - tAdvance;
        const row = ws2.getRow(sRowIdx);
        row.height = 22;

        const cellData = [
          { val: idx + 1, align: 'center', bold: false },
          { val: team.name, align: 'left', bold: true },
          { val: team.leader || '', align: 'left', bold: false },
          { val: team.phone || '', align: 'center', bold: false },
          { val: team.defaultRate || 0, align: 'right', fmt: '#,##0' },
          { val: tDays, align: 'center', bold: true },
          { val: tOt, align: 'center', bold: false },
          { val: tAmount, align: 'right', fmt: '#,##0', bold: true },
          { val: tAdvance, align: 'right', fmt: '#,##0' },
          { val: tRemaining, align: 'right', fmt: '#,##0', bold: true }
        ];

        cellData.forEach((d, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = d.val;
          cell.border = thinBorder;
          cell.font = { name: 'Times New Roman', size: 10, bold: !!d.bold };
          cell.alignment = { vertical: 'middle', horizontal: d.align };
          if (d.fmt) cell.numFmt = d.fmt;
        });

        sumTotDays += tDays;
        sumTotOt += tOt;
        sumTotAmount += tAmount;
        sumTotAdvance += tAdvance;
        sumTotRemaining += tRemaining;
        sRowIdx++;
      });

      // Total Row Sheet 2
      const totRow2 = ws2.getRow(sRowIdx);
      totRow2.height = 24;
      ws2.mergeCells(sRowIdx, 1, sRowIdx, 5);
      const cellTot2Label = totRow2.getCell(1);
      cellTot2Label.value = 'TỔNG CỘNG TOÀN CÔNG TRƯỜNG';
      cellTot2Label.font = { name: 'Times New Roman', size: 10, bold: true };
      cellTot2Label.alignment = { vertical: 'middle', horizontal: 'center' };

      const doubleBottomBorder = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'double', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } }
      };

      for (let c = 1; c <= 5; c++) {
        totRow2.getCell(c).border = doubleBottomBorder;
        totRow2.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F7' } };
      }

      const totColsValues = [
        { col: 6, val: sumTotDays, align: 'center' },
        { col: 7, val: sumTotOt, align: 'center' },
        { col: 8, val: sumTotAmount, align: 'right', fmt: '#,##0' },
        { col: 9, val: sumTotAdvance, align: 'right', fmt: '#,##0' },
        { col: 10, val: sumTotRemaining, align: 'right', fmt: '#,##0' }
      ];

      totColsValues.forEach(tc => {
        const cell = totRow2.getCell(tc.col);
        cell.value = tc.val;
        cell.font = { name: 'Times New Roman', size: 10, bold: true };
        cell.alignment = { vertical: 'middle', horizontal: tc.align };
        cell.border = doubleBottomBorder;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F7' } };
        if (tc.fmt) cell.numFmt = tc.fmt;
      });

      // Signatures Sheet 2
      sRowIdx += 2;
      ws2.mergeCells(sRowIdx, 7, sRowIdx, 10);
      const cSignDate2 = ws2.getCell(sRowIdx, 7);
      cSignDate2.value = dateStr;
      cSignDate2.font = { name: 'Times New Roman', size: 10, italic: true };
      cSignDate2.alignment = { vertical: 'middle', horizontal: 'center' };
      sRowIdx++;

      ws2.mergeCells(sRowIdx, 2, sRowIdx, 4);
      const c2LeftTitle = ws2.getCell(sRowIdx, 2);
      c2LeftTitle.value = 'ĐẠI DIỆN ĐỘI KHOÁN';
      c2LeftTitle.font = { name: 'Times New Roman', size: 11, bold: true };
      c2LeftTitle.alignment = { vertical: 'middle', horizontal: 'center' };

      ws2.mergeCells(sRowIdx, 7, sRowIdx, 10);
      const c2RightTitle = ws2.getCell(sRowIdx, 7);
      c2RightTitle.value = 'NGƯỜI LẬP BẢNG';
      c2RightTitle.font = { name: 'Times New Roman', size: 11, bold: true };
      c2RightTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      sRowIdx++;

      ws2.mergeCells(sRowIdx, 2, sRowIdx, 4);
      const c2LeftNote = ws2.getCell(sRowIdx, 2);
      c2LeftNote.value = '(Ký, ghi rõ họ tên)';
      c2LeftNote.font = { name: 'Times New Roman', size: 9, italic: true };
      c2LeftNote.alignment = { vertical: 'middle', horizontal: 'center' };

      ws2.mergeCells(sRowIdx, 7, sRowIdx, 10);
      const c2RightNote = ws2.getCell(sRowIdx, 7);
      c2RightNote.value = '(Ký, ghi rõ họ tên)';
      c2RightNote.font = { name: 'Times New Roman', size: 9, italic: true };
      c2RightNote.alignment = { vertical: 'middle', horizontal: 'center' };

      // Set widths for Sheet 2
      ws2.getColumn(1).width = 6;
      ws2.getColumn(2).width = 34;
      ws2.getColumn(3).width = 22;
      ws2.getColumn(4).width = 15;
      ws2.getColumn(5).width = 16;
      ws2.getColumn(6).width = 12;
      ws2.getColumn(7).width = 12;
      ws2.getColumn(8).width = 18;
      ws2.getColumn(9).width = 16;
      ws2.getColumn(10).width = 18;

      // Xuất file tải về
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const fileName = `Lich_Cham_Cong_${period.fileSuffix}.xlsx`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showToast(`Đã xuất file Lịch Chấm Công: ${fileName}`, 'success');
      return;
    } catch (err) {
      console.error('Lỗi xuất ExcelJS Calendar Grid, chuyển sang fallback:', err);
    }
  }

  // Fallback đơn giản nếu không tải được ExcelJS
  if (typeof XLSX === 'undefined') {
    showToast('Thư viện Excel đang tải, vui lòng thử lại sau 2 giây', 'error');
    return;
  }
  const summaryHeaders = ['STT', 'Đội Khoán', 'Người Đại Diện', 'SĐT', 'Đơn Giá/Công', 'Tổng Công', 'Tổng OT', 'Tổng Tiền Công', 'Đã Tạm Ứng', 'Còn Lại Phải Trả'];
  const summaryRows = [
    [`BẢNG TỔNG HỢP THANH TOÁN TIỀN KHOÁN - ${period.label.toUpperCase()}`],
    [`Đơn vị: ${state.settings.companyName || 'Chấm công đội_HIREE'}`],
    [],
    summaryHeaders
  ];
  targetTeams.forEach((team, idx) => {
    const teamAtt = periodAttendance.filter(a => a.teamId === team.id);
    const teamAdv = periodAdvances.filter(adv => adv.teamId === team.id);
    let tDays = 0, tOt = 0, tAmount = 0, tAdvance = 0;
    teamAtt.forEach(a => {
      tDays += (a.totalWorkDays || 0);
      tOt += (a.otHours || 0);
      tAmount += getRecordTotalAmount(a, team);
    });
    teamAdv.forEach(adv => {
      tAdvance += (adv.amount || 0);
    });
    summaryRows.push([
      idx + 1, team.name, team.leader || '', team.phone || '',
      team.defaultRate || 0, tDays, tOt, tAmount, tAdvance, tAmount - tAdvance
    ]);
  });
  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Tong_Hop_Thanh_Toan');
  const fileName = `Lich_Cham_Cong_${period.fileSuffix}.xlsx`;
  XLSX.writeFile(wb, fileName);
  showToast(`Đã xuất file Excel: ${fileName}`, 'success');
});

// ========================================================
// HỆ THỐNG IN ẤN CHUYÊN NGHIỆP: A4 DỌC & A4 NGANG
// ========================================================

// Hàm thiết lập khổ giấy in linh hoạt theo chế độ
function setPrintPageOrientation(isLandscape = false) {
  let styleEl = document.getElementById('dynamicPrintPageStyle');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamicPrintPageStyle';
    document.head.appendChild(styleEl);
  }
  if (isLandscape) {
    styleEl.textContent = '@page { size: A4 landscape; margin: 8mm 6mm 8mm 6mm; }';
  } else {
    styleEl.textContent = '@page { size: A4 portrait; margin: 10mm 10mm 10mm 10mm; }';
  }
}

// 1. IN QUYẾT TOÁN TIỀN (A4 DỌC)
document.getElementById('btnPrintSettlement')?.addEventListener('click', () => {
  const period = getReportPeriod();
  const rawFilterTeam = document.getElementById('reportFilterTeam')?.value || 'ALL';
  const isFilterAll = (!rawFilterTeam || rawFilterTeam === 'ALL');

  const activeTeams = isFilterAll
    ? state.teams
    : state.teams.filter(t => t.id === rawFilterTeam);

  if (activeTeams.length === 0) {
    showToast('Không có đội khoán nào để in quyết toán.', 'error');
    return;
  }

  // Cập nhật thông tin Header
  const dateFormatted = new Date().toLocaleDateString('vi-VN');
  document.getElementById('printSettlementDate').textContent = dateFormatted;
  document.getElementById('printSettlementMonth').textContent = period.label.toUpperCase();
  document.getElementById('printSettlementTeamFilter').textContent = isFilterAll
    ? '(Toàn bộ các đội khoán công trình)'
    : `(Đang lọc chi tiết: ${activeTeams[0]?.name || ''})`;

  // Lấy dữ liệu attendance và tạm ứng theo kỳ đang chọn
  const periodAttendance = period.attendance;
  const periodAdvances = period.advances;

  let totalDaysAll = 0;
  let totalOtAll = 0;
  let totalAmountAll = 0;
  let totalAdvanceAll = 0;

  let tbodyHtml = '';
  activeTeams.forEach((team, index) => {
    const teamAtt = periodAttendance.filter(a => a.teamId === team.id);
    const teamAdv = periodAdvances.filter(adv => adv.teamId === team.id);

    let tDays = 0;
    let tOt = 0;
    let tAmount = 0;
    let tAdvance = 0;

    teamAtt.forEach(a => {
      tDays += (a.totalWorkDays || 0);
      tOt += (a.otHours || 0);
      tAmount += getRecordTotalAmount(a, team);
    });

    teamAdv.forEach(adv => {
      tAdvance += (adv.amount || 0);
    });

    const tRemaining = tAmount - tAdvance;

    totalDaysAll += tDays;
    totalOtAll += tOt;
    totalAmountAll += tAmount;
    totalAdvanceAll += tAdvance;

    tbodyHtml += `
      <tr class="border border-gray-400">
        <td class="p-1.5 border border-gray-400 text-center">${index + 1}</td>
        <td class="p-1.5 border border-gray-400 font-bold text-gray-900">${escapeHtml(team.name)}</td>
        <td class="p-1.5 border border-gray-400 text-[11px] text-gray-700">${escapeHtml(team.leader || '--')} • ${escapeHtml(team.phone || '--')}</td>
        <td class="p-1.5 border border-gray-400 text-right">${formatMoney(team.defaultRate)}</td>
        <td class="p-1.5 border border-gray-400 text-center font-bold text-blue-900">${tDays}</td>
        <td class="p-1.5 border border-gray-400 text-center font-bold text-amber-900">${tOt}h</td>
        <td class="p-1.5 border border-gray-400 text-right font-bold text-gray-900">${formatMoney(tAmount)}</td>
        <td class="p-1.5 border border-gray-400 text-right font-bold text-amber-900">${formatMoney(tAdvance)}</td>
        <td class="p-1.5 border border-gray-400 text-right font-black ${tRemaining > 0 ? 'text-emerald-900' : 'text-gray-700'}">${formatMoney(tRemaining)}</td>
      </tr>
    `;
  });

  const totalRemainingAll = totalAmountAll - totalAdvanceAll;

  // Cập nhật thẻ tóm tắt
  document.getElementById('printKpiDays').textContent = `${totalDaysAll} công`;
  document.getElementById('printKpiAmount').textContent = formatMoney(totalAmountAll);
  document.getElementById('printKpiAdvance').textContent = formatMoney(totalAdvanceAll);
  document.getElementById('printKpiRemaining').textContent = formatMoney(totalRemainingAll);

  // Render Body và Footer
  document.getElementById('printSettlementTableBody').innerHTML = tbodyHtml;
  document.getElementById('printSettlementTableFoot').innerHTML = `
    <tr class="bg-gray-100 font-black border-2 border-gray-600 text-gray-950">
      <td colspan="4" class="p-2 border border-gray-400 text-center uppercase tracking-wider">TỔNG CỘNG TOÀN CÔNG TRƯỜNG</td>
      <td class="p-2 border border-gray-400 text-center text-blue-950">${totalDaysAll}</td>
      <td class="p-2 border border-gray-400 text-center text-amber-950">${totalOtAll}h</td>
      <td class="p-2 border border-gray-400 text-right text-gray-950">${formatMoney(totalAmountAll)}</td>
      <td class="p-2 border border-gray-400 text-right text-amber-950">${formatMoney(totalAdvanceAll)}</td>
      <td class="p-2 border border-gray-400 text-right text-emerald-950 text-sm">${formatMoney(totalRemainingAll)}</td>
    </tr>
  `;

  // Kích hoạt in A4 Dọc
  setPrintPageOrientation(false);
  document.body.className = 'printing-settlement';

  setTimeout(() => {
    window.print();
  }, 100);

  window.onafterprint = () => {
    document.body.className = '';
  };
});

// 2. IN BẢNG CÔNG (A4 NGANG - HỖ TRỢ CẢ 1 THÁNG LẪN KHOẢNG NHIỀU THÁNG)
document.getElementById('btnPrintMatrix')?.addEventListener('click', () => {
  const period = getReportPeriod();
  const rawFilterTeam = document.getElementById('reportFilterTeam')?.value || 'ALL';
  const isFilterAll = (!rawFilterTeam || rawFilterTeam === 'ALL');

  const activeTeams = isFilterAll
    ? state.teams
    : state.teams.filter(t => t.id === rawFilterTeam);

  if (activeTeams.length === 0) {
    showToast('Không có đội khoán nào để in bảng công.', 'error');
    return;
  }

  const dateFormatted = new Date().toLocaleDateString('vi-VN');
  document.getElementById('printMatrixDate').textContent = dateFormatted;
  document.getElementById('printMatrixMonth').textContent = period.label.toUpperCase();
  document.getElementById('printMatrixTeamFilter').textContent = isFilterAll
    ? ''
    : `(Đang lọc: ${activeTeams[0]?.name || ''})`;

  const periodAttendance = period.attendance;
  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  // Hàm dựng 1 bảng ma trận cho 1 nhóm ngày (tối đa 31 cột ngày để vừa khít A4 ngang)
  function buildMatrixTableHtml(daysSlice, subHeading = '', showMonthInCol = false) {
    let theadHtml = `
      <thead>
        <tr class="bg-gray-100 font-bold text-gray-900 border border-gray-400">
          <th rowspan="2" class="col-team p-1 border border-gray-400">Đội Khoán / Ngày</th>
    `;
    daysSlice.forEach(d => {
      const colLabel = showMonthInCol ? `${d.day}/${d.month}` : `${d.day}`;
      theadHtml += `<th class="p-0.5 border border-gray-400 ${d.isSunday ? 'is-sunday' : ''}">${colLabel}</th>`;
    });
    theadHtml += `
          <th rowspan="2" class="col-sum-day p-1 border border-gray-400">Tổng Công</th>
          <th rowspan="2" class="col-sum-ot p-1 border border-gray-400">Tổng OT</th>
          <th rowspan="2" class="col-sum-amount p-1 border border-gray-400">Thành Tiền</th>
        </tr>
        <tr class="bg-gray-50 text-[6.5pt] font-semibold text-gray-700 border border-gray-400">
    `;
    daysSlice.forEach(d => {
      theadHtml += `<th class="p-0 border border-gray-400 ${d.isSunday ? 'is-sunday text-red-600 font-bold' : ''}">${dayNames[d.dayOfWeek]}</th>`;
    });
    theadHtml += `</tr></thead>`;

    let tbodyHtml = '<tbody>';
    let totalDaysAll = 0;
    let totalOtAll = 0;
    let totalAmountAll = 0;

    activeTeams.forEach(team => {
      let teamDays = 0;
      let teamOt = 0;
      let teamAmount = 0;

      tbodyHtml += `<tr class="border border-gray-400"><td class="col-team p-1 border border-gray-400">${escapeHtml(team.name)}</td>`;

      daysSlice.forEach(d => {
        const rec = periodAttendance.find(a => a.date === d.dateStr && a.teamId === team.id);
        if (rec && (rec.totalWorkDays > 0 || rec.otHours > 0)) {
          teamDays += (rec.totalWorkDays || 0);
          teamOt += (rec.otHours || 0);
          teamAmount += getRecordTotalAmount(rec, team);

          tbodyHtml += `
            <td class="p-0.5 border border-gray-400 has-work ${d.isSunday ? 'is-sunday' : ''}">
              ${rec.totalWorkDays || 0}${rec.otHours ? `<span class="ot-text">+${rec.otHours}h</span>` : ''}
            </td>
          `;
        } else {
          tbodyHtml += `<td class="p-0.5 border border-gray-400 text-gray-300 ${d.isSunday ? 'is-sunday' : ''}">•</td>`;
        }
      });

      totalDaysAll += teamDays;
      totalOtAll += teamOt;
      totalAmountAll += teamAmount;

      tbodyHtml += `
        <td class="col-sum-day p-1 border border-gray-400 text-blue-900">${teamDays}</td>
        <td class="col-sum-ot p-1 border border-gray-400 text-amber-900">${teamOt}h</td>
        <td class="col-sum-amount p-1 border border-gray-400 text-emerald-900">${formatMoney(teamAmount)}</td>
      </tr>`;
    });
    tbodyHtml += '</tbody>';

    let tfootHtml = `
      <tfoot>
        <tr class="bg-gray-100 font-bold border-2 border-gray-600 text-gray-950">
          <td class="col-team p-1 border border-gray-400 uppercase text-[7pt]">Tổng Công / Ngày</td>
    `;
    daysSlice.forEach(d => {
      let dayWorkSum = 0;
      periodAttendance
        .filter(a => a.date === d.dateStr && activeTeams.some(t => t.id === a.teamId))
        .forEach(a => { dayWorkSum += (a.totalWorkDays || 0); });

      tfootHtml += `
        <td class="p-0.5 border border-gray-400 ${d.isSunday ? 'is-sunday' : ''} ${dayWorkSum > 0 ? 'font-black text-blue-950' : 'text-gray-400'}">
          ${dayWorkSum > 0 ? dayWorkSum : '-'}
        </td>
      `;
    });

    tfootHtml += `
          <td class="col-sum-day p-1 border border-gray-400 text-blue-950 font-black">${totalDaysAll}</td>
          <td class="col-sum-ot p-1 border border-gray-400 text-amber-950 font-black">${totalOtAll}h</td>
          <td class="col-sum-amount p-1 border border-gray-400 text-emerald-950 font-black">${formatMoney(totalAmountAll)}</td>
        </tr>
      </tfoot>
    `;

    const headingHtml = subHeading
      ? `<p class="text-[10px] font-bold text-gray-800 uppercase mb-1 mt-2">${subHeading}</p>`
      : '';
    return {
      html: `${headingHtml}<table class="w-full text-center border-collapse print-table-matrix">${theadHtml}${tbodyHtml}${tfootHtml}</table>`,
      totalDaysAll,
      totalOtAll,
      totalAmountAll
    };
  }

  const wrapper = document.getElementById('printMatrixWrapper');
  if (wrapper) {
    if (period.dateList.length <= 31) {
      const showMonth = period.monthsList.length > 1;
      const built = buildMatrixTableHtml(period.dateList, '', showMonth);
      wrapper.innerHTML = built.html;
    } else {
      // Khoảng ngày > 31 ngày: tách gọn theo từng tháng để luôn vừa khít khổ A4 ngang
      let combinedHtml = '';
      let grandDays = 0;
      let grandOt = 0;
      let grandAmount = 0;

      period.monthsList.forEach(mInfo => {
        const monthDays = period.dateList.filter(d => d.dateStr.startsWith(mInfo.monthKey));
        if (monthDays.length === 0) return;
        const built = buildMatrixTableHtml(monthDays, `Chi tiết Tháng ${mInfo.monthStr}/${mInfo.yearStr}`, false);
        combinedHtml += built.html;
        grandDays += built.totalDaysAll;
        grandOt += built.totalOtAll;
        grandAmount += built.totalAmountAll;
      });

      combinedHtml += `
        <div class="mt-2 p-2 bg-gray-100 border-2 border-gray-700 flex items-center justify-between text-xs font-black text-gray-900">
          <span>TỔNG CỘNG TOÀN KỲ (${period.shortLabel}):</span>
          <span>${grandDays} công &nbsp;|&nbsp; ${grandOt}h OT &nbsp;|&nbsp; Thành tiền: ${formatMoney(grandAmount)}</span>
        </div>
      `;
      wrapper.innerHTML = combinedHtml;
    }
  }

  // Kích hoạt in A4 Ngang
  setPrintPageOrientation(true);
  document.body.className = 'printing-matrix';

  setTimeout(() => {
    window.print();
  }, 100);

  window.onafterprint = () => {
    document.body.className = '';
  };
});


// ========================================================
// TAB 4: TẠM ỨNG & QUYẾT TOÁN
// ========================================================

function renderAdvancesTable() {
  const tbody = document.getElementById('advancesTableBody');
  if (!tbody) return;

  if (state.advances.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-10 text-slate-400">
          Chưa có phiếu tạm ứng nào được ghi nhận.
        </td>
      </tr>
    `;
    return;
  }

  // Sắp xếp ngày mới nhất lên đầu
  const sorted = [...state.advances].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  tbody.innerHTML = sorted.map((adv, idx) => {
    return `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100">
        <td class="py-3 px-4 text-center text-slate-400 font-bold">${idx + 1}</td>
        <td class="py-3 px-4 font-semibold text-slate-700">${formatDateDisplay(adv.date)}</td>
        <td class="py-3 px-4 font-bold text-slate-800">${escapeHtml(adv.teamName)}</td>
        <td class="py-3 px-4 text-slate-700 font-medium">${escapeHtml(adv.recipient || '--')}</td>
        <td class="py-3 px-4 text-right font-extrabold text-purple-700">${formatMoney(adv.amount)}</td>
        <td class="py-3 px-4 text-xs text-slate-600">${escapeHtml(adv.reason || '--')}</td>
        <td class="py-3 px-4 text-xs text-slate-500">${escapeHtml(adv.note || '--')}</td>
        <td class="py-3 px-4 text-center">
          <button type="button" onclick="deleteAdvance('${adv.id}')" title="Xóa phiếu tạm ứng" class="text-slate-400 hover:text-red-600 transition p-1">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

async function deleteAdvance(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa phiếu tạm ứng này?')) return;
  try {
    const res = await fetch(`/api/advances/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      showToast('Đã xóa phiếu tạm ứng', 'success');
      await refreshData();
      renderAdvancesTable();
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi khi xóa', 'error');
  }
}


// ========================================================
// TAB 5: QUẢN LÝ ĐỘI KHOÁN & CÀI ĐẶT HỆ THỐNG
// ========================================================

function renderTeamsConfig() {
  const container = document.getElementById('teamsConfigList');
  if (!container) return;

  container.innerHTML = state.teams.map(team => {
    const workerCount = (team.workers || []).length;
    return `
      <div class="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h4 class="font-bold text-slate-800 text-base flex items-center gap-2">
              ${escapeHtml(team.name)}
              <span class="text-xs bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded-full border border-blue-200">
                ${workerCount} thợ
              </span>
            </h4>
            <p class="text-xs text-slate-500 mt-1">
              Người đại diện: <b>${escapeHtml(team.leader || 'Chưa rõ')}</b> • SĐT: <b>${escapeHtml(team.phone || 'Chưa có')}</b>
            </p>
            <p class="text-xs text-emerald-700 font-bold mt-1">
              Đơn giá công: ${formatMoney(team.defaultRate)} / ${team.unit || 'Công'}
            </p>
            ${team.note ? `<p class="text-[11px] text-slate-500 italic mt-1">${escapeHtml(team.note)}</p>` : ''}
          </div>

          <div class="flex items-center gap-1.5">
            <button onclick="openEditTeamModal('${team.id}')" class="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-2.5 py-1.5 rounded-lg transition">
              Sửa
            </button>
            <button onclick="deleteTeam('${team.id}')" class="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold px-2.5 py-1.5 rounded-lg transition">
              Xóa
            </button>
          </div>
        </div>

        <!-- Danh sách thợ trong đội -->
        <div class="mt-3 pt-3 border-t border-slate-100">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-slate-600">Thành viên đội (${workerCount} người):</span>
            <button onclick="openAddWorkerModal('${team.id}')" class="text-[11px] font-bold text-indigo-600 hover:text-indigo-800">
              + Thêm thợ
            </button>
          </div>

          <div class="flex flex-wrap gap-1.5">
            ${(team.workers || []).map(w => `
              <span class="inline-flex items-center gap-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg">
                <b>${escapeHtml(w.name)}</b>
                <span class="text-[10px] text-slate-400">(${w.role})</span>
                <button type="button" onclick="removeWorkerFromTeam('${team.id}', '${w.id}')" class="text-slate-300 hover:text-red-500 font-bold">×</button>
              </span>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Lưu Cấu Hình Dự Án
document.getElementById('btnSaveSettings')?.addEventListener('click', async () => {
  const projectName = document.getElementById('settingProjectName')?.value;
  const companyName = document.getElementById('settingCompanyName')?.value;
  const defaultOtMultiplier = parseFloat(document.getElementById('settingOtMultiplier')?.value) || 1.5;

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectName, companyName, defaultOtMultiplier })
    });
    const json = await res.json();
    if (json.success) {
      showToast('Đã lưu cấu hình dự án!', 'success');
      document.getElementById('topProjectName').textContent = `${projectName} • Quản lý công nhật & đội khoán`;
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi khi lưu cấu hình', 'error');
  }
});

// Sao lưu & Khôi phục
document.getElementById('btnExportBackup')?.addEventListener('click', () => {
  window.location.href = '/api/backup/export';
});

document.getElementById('fileRestoreBackup')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const parsed = JSON.parse(event.target.result);
      if (!confirm('Khôi phục sẽ thay thế dữ liệu hiện tại bằng file backup. Bạn có chắc chắn muốn tiếp tục?')) return;

      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed)
      });
      const json = await res.json();
      if (json.success) {
        showToast('Khôi phục dữ liệu thành công!', 'success');
        await refreshData();
        switchTab('tab-quick');
      } else {
        showToast(json.message || 'Lỗi khi khôi phục', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('File backup không hợp lệ', 'error');
    }
  };
  reader.readAsText(file);
});


// ========================================================
// CÁC HÀM XỬ LÝ MODALS & FORM
// ========================================================

function initModals() {
  document.querySelectorAll('.btn-close-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      closeAllModals();
    });
  });

  // Modal Đội Khoán
  document.getElementById('btnOpenAddTeamModal')?.addEventListener('click', () => {
    document.getElementById('modalTeamTitle').textContent = 'Thêm Đội Khoán Mới';
    document.getElementById('formTeam').reset();
    document.getElementById('teamModalId').value = '';
    openModal('modalTeam');
  });

  document.getElementById('formTeam')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('teamModalId').value;
    const name = document.getElementById('teamModalName').value;
    const leader = document.getElementById('teamModalLeader').value;
    const phone = document.getElementById('teamModalPhone').value;
    const defaultRate = parseFloat(document.getElementById('teamModalRate').value) || 0;
    const note = document.getElementById('teamModalNote').value;

    const payload = { name, leader, phone, defaultRate, note };

    try {
      let res;
      if (id) {
        res = await fetch(`/api/teams/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch('/api/teams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      const json = await res.json();
      if (json.success) {
        showToast('Đã lưu đội khoán thành công!', 'success');
        closeAllModals();
        await refreshData();
        populateTeamDropdowns();
        renderTeamsConfig();
      }
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu đội', 'error');
    }
  });

  // Modal Thợ
  document.getElementById('btnOpenAddWorkerModal')?.addEventListener('click', () => {
    const teamSelect = document.getElementById('detailSelectTeam');
    if (teamSelect && teamSelect.value) {
      openAddWorkerModal(teamSelect.value);
    }
  });

  document.getElementById('formWorker')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const teamId = document.getElementById('workerModalTeamId').value;
    const name = document.getElementById('workerModalName').value;
    const role = document.getElementById('workerModalRole').value;
    const phone = document.getElementById('workerModalPhone').value;

    const team = state.teams.find(t => t.id === teamId);
    if (!team) return;

    if (!team.workers) team.workers = [];
    team.workers.push({
      id: 'w_' + Date.now(),
      name,
      role,
      phone
    });

    try {
      const res = await fetch(`/api/teams/${teamId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workers: team.workers })
      });
      const json = await res.json();
      if (json.success) {
        showToast(`Đã thêm thợ "${name}" vào đội!`, 'success');
        closeAllModals();
        await refreshData();
        if (state.currentTab === 'tab-detail') renderDetailAttendanceView();
        if (state.currentTab === 'tab-teams') renderTeamsConfig();
      }
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi thêm thợ', 'error');
    }
  });

  // Modal Tạm Ứng
  document.getElementById('btnOpenAddAdvanceModal')?.addEventListener('click', () => {
    document.getElementById('formAdvance').reset();
    document.getElementById('advanceModalDate').value = state.selectedDate;
    openModal('modalAdvance');
  });

  document.getElementById('formAdvance')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.textContent : 'Lưu Phiếu Tạm Ứng';

    const date = document.getElementById('advanceModalDate').value;
    const teamId = document.getElementById('advanceModalTeamId').value;
    const amount = parseFloat(document.getElementById('advanceModalAmount').value) || 0;
    const recipient = document.getElementById('advanceModalRecipient').value;
    const reason = document.getElementById('advanceModalReason').value;
    const note = document.getElementById('advanceModalNote').value;

    if (!teamId) {
      showToast('Vui lòng chọn Đội Khoán', 'error');
      return;
    }
    if (amount <= 0) {
      showToast('Vui lòng nhập số tiền ứng lớn hơn 0', 'error');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }

    try {
      const res = await fetch('/api/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, teamId, amount, recipient, reason, note })
      });
      const text = await res.text();
      let json = {};
      try {
        json = JSON.parse(text);
      } catch (_) {
        throw new Error('Máy chủ trả về lỗi không hợp lệ (HTTP ' + res.status + ')');
      }

      if (res.ok && json.success) {
        showToast('Đã tạo phiếu tạm ứng thành công!', 'success');
        closeAllModals();
        await refreshData();
        renderAdvancesTable();
      } else {
        showToast(json.message || 'Không thể lưu phiếu tạm ứng', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Lỗi khi tạo phiếu tạm ứng', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalBtnText;
      }
    }
  });
  // Modal Chia Sẻ Link Cho Điện Thoại (4G Online)
  document.getElementById('btnOpenShareOnlineModal')?.addEventListener('click', () => {
    openModal('modalShareOnline');
    checkOnlineStatus(true);
  });

  document.getElementById('btnCopyPublicUrl')?.addEventListener('click', () => {
    const urlInput = document.getElementById('inputPublicUrl');
    if (urlInput && urlInput.value && urlInput.value.startsWith('http')) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(urlInput.value).then(() => {
          showToast('Đã sao chép link! Dán vào Zalo để gửi cho mọi người', 'success');
        }).catch(() => {
          urlInput.select();
          document.execCommand('copy');
          showToast('Đã sao chép link!', 'success');
        });
      } else {
        urlInput.select();
        document.execCommand('copy');
        showToast('Đã sao chép link!', 'success');
      }
    } else {
      showToast('Đang kết nối link, vui lòng chờ vài giây...', 'info');
    }
  });
}

function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove('hidden');
}

function closeAllModals() {
  ['modalShareOnline', 'modalTeam', 'modalWorker', 'modalAdvance'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
}

// Kiểm tra và cập nhật trạng thái link Online
async function checkOnlineStatus(isManual = false) {
  try {
    const res = await fetch('/api/online-status');
    const json = await res.json();
    if (json.success) {
      const urlInput = document.getElementById('inputPublicUrl');
      const imgQr = document.getElementById('imgQrCode');
      const loadingQr = document.getElementById('qrCodeLoading');
      const statusText = document.getElementById('shareModalStatus');

      const targetUrl = json.publicUrl || json.localUrl;

      if (urlInput && targetUrl) {
        urlInput.value = targetUrl;
      }

      if (json.qrCode && imgQr) {
        imgQr.src = json.qrCode;
        imgQr.classList.remove('hidden');
        if (loadingQr) loadingQr.classList.add('hidden');
      }

      if (statusText) {
        if (json.isVercel) {
          statusText.textContent = '🟢 Đang chạy trên Vercel Cloud 24/7 (chamcongkhoan-hiree.vercel.app)';
          statusText.className = 'text-emerald-700 font-bold';
        } else if (json.publicUrl) {
          statusText.textContent = '🟢 Kênh Online Toàn Cầu Đang Sẵn Sàng (4G/5G)';
          statusText.className = 'text-emerald-700 font-bold';
        } else {
          statusText.textContent = '🟡 Đang kết nối Online...';
        }
      }
    }
  } catch (e) {
    console.error('Lỗi kiểm tra online status:', e);
  }
}

function openEditTeamModal(teamId) {
  const team = state.teams.find(t => t.id === teamId);
  if (!team) return;

  document.getElementById('modalTeamTitle').textContent = 'Chỉnh Sửa Đội Khoán';
  document.getElementById('teamModalId').value = team.id;
  document.getElementById('teamModalName').value = team.name || '';
  document.getElementById('teamModalLeader').value = team.leader || '';
  document.getElementById('teamModalPhone').value = team.phone || '';
  document.getElementById('teamModalRate').value = team.defaultRate || '';
  document.getElementById('teamModalNote').value = team.note || '';

  openModal('modalTeam');
}

async function deleteTeam(teamId) {
  const team = state.teams.find(t => t.id === teamId);
  if (!team) return;

  if (!confirm(`Bạn có chắc muốn xóa đội "${team.name}"? Dữ liệu chấm công trước đó của đội này vẫn được bảo toàn trong lịch sử.`)) return;

  try {
    const res = await fetch(`/api/teams/${teamId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      showToast(`Đã xóa đội "${team.name}"`, 'success');
      await refreshData();
      populateTeamDropdowns();
      renderTeamsConfig();
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi khi xóa đội', 'error');
  }
}

function openAddWorkerModal(teamId) {
  document.getElementById('workerModalTeamId').value = teamId;
  document.getElementById('formWorker').reset();
  openModal('modalWorker');
}

async function removeWorkerFromTeam(teamId, workerId) {
  const team = state.teams.find(t => t.id === teamId);
  if (!team || !team.workers) return;

  const worker = team.workers.find(w => w.id === workerId);
  if (!confirm(`Xóa thợ "${worker ? worker.name : ''}" khỏi danh sách thành viên đội?`)) return;

  team.workers = team.workers.filter(w => w.id !== workerId);

  try {
    const res = await fetch(`/api/teams/${teamId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workers: team.workers })
    });
    const json = await res.json();
    if (json.success) {
      showToast('Đã xóa thợ khỏi đội', 'success');
      await refreshData();
      if (state.currentTab === 'tab-detail') renderDetailAttendanceView();
      if (state.currentTab === 'tab-teams') renderTeamsConfig();
    }
  } catch (err) {
    console.error(err);
    showToast('Lỗi khi xóa thợ', 'error');
  }
}


// ========================================================
// HÀM TIỆN ÍCH DÙNG CHUNG
// ========================================================

async function refreshData() {
  try {
    const res = await fetch('/api/data');
    const json = await res.json();
    if (json.success && json.data) {
      state.settings = json.data.settings || {};
      state.teams = json.data.teams || [];
      state.attendance = json.data.attendance || [];
      state.advances = json.data.advances || [];
      saveLocalBackup();
      renderQuickAttendance();
    }
  } catch (err) {
    console.error('Lỗi khi làm mới dữ liệu:', err);
  }
}

let toastHideTimer = null;

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toastMsg');
  const iconEl = document.getElementById('toastIcon');

  if (!toast || !msgEl) return;

  msgEl.textContent = message;

  if (iconEl) {
    let iconName = 'check-circle';
    let iconClass = 'w-5 h-5 text-emerald-400';
    if (type === 'error') {
      iconName = 'alert-circle';
      iconClass = 'w-5 h-5 text-rose-400';
    } else if (type === 'info') {
      iconName = 'info';
      iconClass = 'w-5 h-5 text-blue-400';
    }
    const freshIcon = document.createElement('i');
    freshIcon.id = 'toastIcon';
    freshIcon.setAttribute('data-lucide', iconName);
    freshIcon.setAttribute('class', iconClass);
    iconEl.replaceWith(freshIcon);
  }

  if (window.lucide) lucide.createIcons();

  toast.classList.remove('translate-y-24', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('translate-y-24', 'opacity-0');
  }, 3000);
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
