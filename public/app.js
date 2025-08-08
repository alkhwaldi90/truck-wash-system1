const apiBase = '/api';

function $(s){ return document.querySelector(s); }
function $all(s){ return document.querySelectorAll(s); }

const loginSection = $('#loginSection');
const appSection = $('#appSection');
const loginForm = $('#loginForm');
const saleForm = $('#saleForm');
const salesTableBody = $('#salesTable tbody');
const qInput = $('#q');
const serviceFilter = $('#serviceFilter');
const filterBtn = $('#filterBtn');
const exportBtn = $('#exportBtn');
const logoutBtn = $('#logoutBtn');
const userInfo = $('#userInfo');

let currentUser = null;

loginForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const fd = new FormData(loginForm);
  const res = await fetch('/api/login', { method:'POST', body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }), headers:{ 'Content-Type':'application/json' } });
  if (res.ok) {
    currentUser = await res.json();
    loginSection.classList.add('hidden');
    appSection.classList.remove('hidden');
    userInfo.textContent = `${currentUser.username} (${currentUser.role})`;
    loadSales();
  } else {
    alert('بيانات دخول غير صحيحة');
  }
});

logoutBtn.addEventListener('click', ()=>{
  currentUser = null;
  loginSection.classList.remove('hidden');
  appSection.classList.add('hidden');
});

saleForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const fd = new FormData(saleForm);
  const res = await fetch('/api/sales', { method:'POST', body: fd });
  if (res.ok) {
    alert('تم الحفظ');
    saleForm.reset();
    loadSales();
  } else {
    alert('خطأ أثناء الحفظ');
  }
});

filterBtn.addEventListener('click', ()=> loadSales());
exportBtn.addEventListener('click', ()=> { window.location = '/api/sales/export/csv'; });

async function loadSales(){
  const params = new URLSearchParams();
  if (qInput.value) params.append('q', qInput.value);
  if (serviceFilter.value) params.append('service', serviceFilter.value);
  const res = await fetch('/api/sales?' + params.toString());
  if (!res.ok) return;
  const rows = await res.json();
  salesTableBody.innerHTML = '';
  rows.forEach((r, idx) => {
    const img = r.image ? `<img class="thumb" src="${r.image}">` : '';
    const tr = `<tr>
      <td>${idx+1}</td>
      <td>${r.truck_number}</td>
      <td>${r.phone || ''}</td>
      <td>${r.service_type}</td>
      <td>${r.additions || ''}</td>
      <td>${r.payment_method || ''}</td>
      <td>${r.entry_time || ''}</td>
      <td>${r.exit_time || ''}</td>
      <td>${img}</td>
      <td><button data-id="${r.id}" class="delBtn">حذف</button></td>
    </tr>`;
    salesTableBody.insertAdjacentHTML('beforeend', tr);
  });
  document.querySelectorAll('.delBtn').forEach(b=> b.addEventListener('click', deleteSale));
}

async function deleteSale(e){
  const id = e.currentTarget.dataset.id;
  if (!confirm('هل تريد الحذف؟')) return;
  const res = await fetch('/api/sales/' + id, { method:'DELETE' });
  if (res.ok) loadSales();
  else alert('خطأ بالحذف');
}
loadSales();
