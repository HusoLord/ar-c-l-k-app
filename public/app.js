// ═══════════════════════════════════════════
// ArıcılıkAI — Unified SPA Application Logic
// ═══════════════════════════════════════════

// ─── SPA Navigation ───
let currentPage = 'landing';
let loggedInUser = null; // { email, name, role }
let savedChatData = {};  // server'dan gelen tüm chat geçmişi

// ─── Dark Mode ───
function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
  const icon = document.getElementById('themeIcon');
  icon.className = isDark ? 'fas fa-moon' : 'fas fa-sun';
  localStorage.setItem('theme', isDark ? 'light' : 'dark');
}
// Load saved theme
(function () {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    setTimeout(() => { const i = document.getElementById('themeIcon'); if (i) i.className = 'fas fa-sun'; }, 0);
  }
})();

function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(n => n.classList.remove('active'));

  document.getElementById('page-' + page).classList.add('active');
  const idx = { landing: 0, chat: 1, knowledge: 2, marketplace: 3, agent: 4, auth: 5 };
  document.querySelectorAll('.nav-link')[idx[page]]?.classList.add('active');

  currentPage = page;
  window.scrollTo(0, 0);
  // Close mobile menu
  document.querySelector('.nav-links')?.classList.remove('open');

  // Show/hide footer on certain pages
  document.getElementById('siteFooter').style.display = (page === 'chat') ? 'none' : 'block';

  // Auto-load agent articles on navigate
  if (page === 'agent') loadAgentArticles();
}

// ─── Check API Status ───
async function checkAPI() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const el = document.getElementById('apiStatus');
    if (data.mode === 'claude') {
      el.className = 'nav-status online';
      el.innerHTML = '<i class="fas fa-circle" style="font-size:8px;"></i> Claude AI Aktif';
    } else {
      el.className = 'nav-status demo';
      el.innerHTML = '<i class="fas fa-circle" style="font-size:8px;"></i> Demo Mod';
    }
  } catch {
    const el = document.getElementById('apiStatus');
    el.className = 'nav-status demo';
    el.innerHTML = '<i class="fas fa-times-circle"></i> Bağlantı Yok';
  }
}

// ═══════════════════════
// AI CHAT
// ═══════════════════════
const categories = [
  { id: 'kovan-bakimi', name: 'Kovan Bakımı', icon: 'fa-house-chimney' },
  { id: 'ana-ari', name: 'Ana Arı', icon: 'fa-crown' },
  { id: 'bal-hasadi', name: 'Bal Hasadı', icon: 'fa-jar' },
  { id: 'ari-hastaliklari', name: 'Arı Hastalıkları', icon: 'fa-virus' },
  { id: 'flora', name: 'Çiçek & Bitki', icon: 'fa-seedling' },
  { id: 'ari-urunleri', name: 'Arı Ürünleri', icon: 'fa-flask' },
  { id: 'mevsimsel', name: 'Mevsimsel Yönetim', icon: 'fa-calendar-alt' },
  { id: 'ekipman', name: 'Ekipman', icon: 'fa-tools' },
  { id: 'mevzuat', name: 'Mevzuat & Hukuk', icon: 'fa-gavel' }
];

let selectedCategory = 'kovan-bakimi';
let chatHistory = [];

function buildCatGrid() {
  const grid = document.getElementById('catGrid');
  grid.innerHTML = categories.map(c => `
    <button class="cat-btn ${c.id === selectedCategory ? 'active' : ''}" onclick="selectCategory('${c.id}')">
      <i class="fas ${c.icon}"></i> ${c.name}
    </button>
  `).join('');
}

function selectCategory(id) {
  selectedCategory = id;
  const cat = categories.find(c => c.id === id);
  document.getElementById('chatCatTitle').innerText = cat.name + ' Uzmanı';

  // Kaydedilmiş geçmiş varsa yükle
  const saved = savedChatData[id];
  if (saved && saved.length > 0) {
    chatHistory = saved.map(m => ({ role: m.role, content: m.content }));
    const msgs = document.getElementById('chatMessages');
    msgs.innerHTML = `<div class="chat-msg ai">Merhaba! 🐝 <strong>${cat.name}</strong> kategorisinde devam ediyoruz. Önceki konuşmalarınız aşağıda.</div>`;
    saved.forEach(m => {
      if (m.role === 'user') {
        msgs.innerHTML += `<div class="chat-msg user">${m.content}</div>`;
      } else {
        msgs.innerHTML += `<div class="chat-msg ai">${renderMarkdown(m.content)}</div>`;
      }
    });
    msgs.scrollTop = msgs.scrollHeight;
  } else {
    chatHistory = [];
    document.getElementById('chatMessages').innerHTML = `<div class="chat-msg ai">Merhaba! 🐝 <strong>${cat.name}</strong> kategorisinde size yardımcı olmaya hazırım. Sorunuzu yazın!</div>`;
  }
  buildCatGrid();
}

function renderMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/^### (.*$)/gm, '<h3>$1</h3>')
    .replace(/^## (.*$)/gm, '<h2>$1</h2>')
    .replace(/^# (.*$)/gm, '<h1>$1</h1>')
    .replace(/^- (.*$)/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    .replace(/^---$/gm, '<hr>')
    .replace(/\n/g, '<br>');
}

async function sendMessage(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  // User message
  const msgs = document.getElementById('chatMessages');
  msgs.innerHTML += `<div class="chat-msg user">${text}</div>`;
  input.value = '';
  msgs.scrollTop = msgs.scrollHeight;

  // Typing indicator
  document.getElementById('typingIndicator').classList.add('active');

  try {
    const payload = {
      message: text,
      category: selectedCategory,
      history: chatHistory
    };
    if (loggedInUser) payload.userId = loggedInUser.email;

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    document.getElementById('typingIndicator').classList.remove('active');

    chatHistory.push({ role: 'user', content: text });
    chatHistory.push({ role: 'assistant', content: data.reply });

    msgs.innerHTML += `<div class="chat-msg ai">${renderMarkdown(data.reply)}</div>`;
  } catch {
    document.getElementById('typingIndicator').classList.remove('active');
    msgs.innerHTML += `<div class="chat-msg ai" style="border-color:var(--red);color:var(--red);">Bağlantı hatası. Sunucunun çalıştığından emin olun.</div>`;
  }
  msgs.scrollTop = msgs.scrollHeight;
}

// ═══════════════════════
// KNOWLEDGE BASE
// ═══════════════════════
const kbCategories = ['Kovan Bakımı', 'Ana Arı', 'Bal Hasadı', 'Arı Hastalıkları', 'Çiçek & Flora', 'Arı Ürünleri', 'Mevsimsel Yönetim', 'Ekipman', 'Mevzuat'];

const articles = [
  { id: 1, cat: 'Kovan Bakımı', title: 'Langstroth vs Dadant: Hangi Kovan?', desc: 'İki popüler kovan tipini karşılaştırıyoruz.', time: '8dk', content: '<h2>Langstroth Kovanı</h2><p>ABD kökenli, dünyada en yaygın modern kovan tipidir. 10 çerçevelik standart boyutu sayesinde ekipman uyumluluğu yüksektir.</p><h2>Dadant Kovanı</h2><p>Daha geniş kuluçkalık alanına sahiptir. Güçlü koloniler için idealdir. Türkiye\'de giderek yaygınlaşmaktadır.</p><ul><li>Langstroth: Standart, ekonomik, kolay bulunur</li><li>Dadant: Geniş kuluçkalık, yüksek bal verimi</li></ul>' },
  { id: 2, cat: 'Arı Hastalıkları', title: 'Varroa Destructor: Teşhis ve Tedavi', desc: 'En büyük arı düşmanına karşı etkili mücadele yöntemleri.', time: '12dk', content: '<h2>Varroa Nedir?</h2><p>Varroa destructor, bal arılarının en yaygın dış paraziti olup koloni çöküş bozukluğunun en büyük nedenlerinden biridir.</p><h2>Teşhis Yöntemleri</h2><ul><li>Pudra şekeri testi</li><li>Alkol yıkama yöntemi</li><li>Doğal düşme sayımı</li></ul><h2>Tedavi</h2><ul><li>Oksalik asit damlatma (kışın)</li><li>Formik asit (yazın)</li><li>Timol bazlı şeritler</li></ul>' },
  { id: 3, cat: 'Bal Hasadı', title: 'Bal Hasadı: Doğru Zaman ve Teknik', desc: 'Maksimum verim için hasat zamanı ve süzme teknikleri.', time: '10dk', content: '<h2>Hasat Zamanı</h2><p>Peteklerin en az %80\'i mühürlenmiş olmalıdır. Refraktometre ile nem ölçümü yapın — %18\'in altı ideal.</p><h2>Süzme İşlemi</h2><ul><li>Soğuk sıkım ile kapak alma</li><li>Santrifüj ile süzme</li><li>48-72 saat dinlendirme</li><li>Cam veya gıda onaylı plastik kavanozlara dolum</li></ul>' },
  { id: 4, cat: 'Ana Arı', title: 'Ana Arı Üretimi: Larva Transferi', desc: 'Kendi ana arınızı nasıl üretirsiniz? Adım adım rehber.', time: '15dk', content: '<h2>Hazırlık</h2><p>Güçlü, sağlıklı bir damızlık koloniden 1 günlük larva seçin.</p><h2>Adımlar</h2><ul><li>Ana arısız başlatıcı koloni hazırlayın</li><li>Plastik hücrelere aşılama yapın</li><li>12 gün sonra olgun hücreleri çiftleştirme kutularına verin</li><li>21 gün sonra yumurtlama kontrolü yapın</li></ul>' },
  { id: 5, cat: 'Çiçek & Flora', title: 'Türkiye Bal Florası Haritası', desc: 'Bölge bölge nektar kaynakları ve bal çeşitleri.', time: '10dk', content: '<h2>Karadeniz</h2><p>Kestane, ıhlamur, ormangülü.</p><h2>Ege</h2><p>Kekik, çam salgısı (Pinus brutia). Dünyanın en önemli çam balı bölgesi.</p><h2>Doğu Anadolu</h2><p>Geven, kır çiçekleri, yüksek rakım florası.</p><h2>Akdeniz</h2><p>Narenciye, kekik, sedir.</p>' },
  { id: 6, cat: 'Arı Ürünleri', title: 'Propolis: Doğanın Antibiyotiği', desc: 'Propolisin faydaları, kalite kriterleri ve kullanımı.', time: '8dk', content: '<h2>Propolis Nedir?</h2><p>Arıların ağaç tomurcuklarından topladığı reçinemsi madde. 300\'den fazla biyoaktif bileşen içerir.</p><h2>Faydaları</h2><ul><li>Güçlü antimikrobiyal etki</li><li>Antioksidan</li><li>Bağışıklık sistemi desteği</li></ul>' },
  { id: 7, cat: 'Mevsimsel Yönetim', title: '12 Aylık Arıcılık Takvimi', desc: 'Ay ay yapılması gereken arıcılık faaliyetleri.', time: '20dk', content: '<h2>Ocak-Şubat</h2><p>Kovan dışından gözlem. Yem kontrolü.</p><h2>Mart-Nisan</h2><p>İlk iç kontrol. Bahar beslemesi. Çerçeve ekleme.</p><h2>Mayıs-Haziran</h2><p>Oğul dönemi. Ana arı kontrolü. Bal süperleri.</p><h2>Temmuz-Ağustos</h2><p>Bal hasadı. Su kaynağı sağlama.</p><h2>Eylül-Ekim</h2><p>Varroa tedavisi. Kışlık hazırlık.</p><h2>Kasım-Aralık</h2><p>Kışlık beslenme. Minimum müdahale.</p>' },
  { id: 8, cat: 'Ekipman', title: 'Yeni Başlayanlar İçin Temel Ekipman', desc: 'Arıcılığa başlamak için gereken temel malzemeler.', time: '7dk', content: '<h2>Temel Ekipman Listesi</h2><ul><li>Koruyucu tulum ve şapka</li><li>Deri veya nitril eldiven</li><li>Dumanlık + yakıt (çam kabuğu)</li><li>Kovan aracı (amerikan bıçağı)</li><li>Arı fırçası</li><li>Bal süzme makinesi (başlangıç için 2 çerçevelik)</li></ul>' },
  { id: 9, cat: 'Mevzuat', title: 'Türkiye\'de AKS Kaydı Nasıl Yapılır?', desc: 'Arıcılık Kayıt Sistemi başvuru süreci adım adım.', time: '6dk', content: '<h2>AKS Nedir?</h2><p>Tarım ve Orman Bakanlığı\'nın arıcıları takip ettiği resmi kayıt sistemidir. Tüm arıcılar kaydolmak zorundadır.</p><h2>Başvuru Adımları</h2><ul><li>İl/İlçe Tarım Müdürlüğü\'ne başvurun</li><li>Kimlik ve adres belgesi götürün</li><li>Kovan sayısını bildirin</li><li>Yıllık güncellemeyi unutmayın</li></ul>' }
];

let kbSelectedCat = null;
let kbSearchTerm = '';

function buildKBSidebar() {
  const list = document.getElementById('kbCatList');
  list.innerHTML = `<div class="kb-cat ${!kbSelectedCat ? 'active' : ''}" onclick="filterKB(null)">Tüm Makaleler <span>${articles.length}</span></div>` +
    kbCategories.map(c => {
      const count = articles.filter(a => a.cat === c).length;
      return `<div class="kb-cat ${kbSelectedCat === c ? 'active' : ''}" onclick="filterKB('${c}')">${c} <span>${count}</span></div>`;
    }).join('');
}

function filterKB(cat) { kbSelectedCat = cat; renderKBArticles(); buildKBSidebar(); }

function searchArticles(val) { kbSearchTerm = val.toLowerCase(); renderKBArticles(); }

function renderKBArticles() {
  let filtered = articles;
  if (kbSelectedCat) filtered = filtered.filter(a => a.cat === kbSelectedCat);
  if (kbSearchTerm) filtered = filtered.filter(a => a.title.toLowerCase().includes(kbSearchTerm) || a.desc.toLowerCase().includes(kbSearchTerm));

  document.getElementById('kbMain').innerHTML = `
    <div class="article-grid">
      ${filtered.map(a => `
        <div class="article-card" onclick="showArticle(${a.id})">
          <div class="ac-cat">${a.cat}</div>
          <h3 class="ac-title">${a.title}</h3>
          <p class="ac-desc">${a.desc}</p>
          <div class="ac-meta"><span><i class="fas fa-clock"></i> ${a.time} okuma</span></div>
        </div>
      `).join('')}
    </div>
    ${filtered.length === 0 ? '<p style="text-align:center;color:var(--gray-400);padding:40px;">Sonuç bulunamadı.</p>' : ''}
  `;
}

function showArticle(id) {
  const a = articles.find(x => x.id === id);
  document.getElementById('kbMain').innerHTML = `
    <div class="article-detail">
      <button class="btn-back" onclick="renderKBArticles()"><i class="fas fa-arrow-left"></i> Geri Dön</button>
      <div class="ac-cat" style="margin-bottom:12px;">${a.cat}</div>
      <h1>${a.title}</h1>
      <div class="ac-meta" style="margin-bottom:32px;"><span><i class="fas fa-clock"></i> ${a.time} okuma</span></div>
      ${a.content}
    </div>
  `;
}

// ═══════════════════════
// MARKETPLACE (API-backed)
// ═══════════════════════
let allProducts = [];

async function renderMarketplace() {
  try {
    const res = await fetch('/api/products');
    allProducts = await res.json();
    displayProducts(allProducts);
  } catch {
    document.getElementById('mpGrid').innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:40px;">Ürünler yüklenemedi.</p>';
  }
}

async function filterProducts() {
  const cat = document.getElementById('filterCategory')?.value || '';
  const region = document.getElementById('filterRegion')?.value || '';
  const verified = document.getElementById('filterVerified')?.checked || false;
  const sort = document.getElementById('sortProducts')?.value || 'new';

  let url = '/api/products?';
  if (cat) url += `category=${encodeURIComponent(cat)}&`;
  if (region) url += `region=${encodeURIComponent(region)}&`;
  if (verified) url += 'verified=true&';

  try {
    const res = await fetch(url);
    let products = await res.json();
    if (sort === 'low') products.sort((a, b) => a.price - b.price);
    else if (sort === 'high') products.sort((a, b) => b.price - a.price);
    displayProducts(products);
  } catch { }
}

function clearFilters() {
  if (document.getElementById('filterCategory')) document.getElementById('filterCategory').value = '';
  if (document.getElementById('filterRegion')) document.getElementById('filterRegion').value = '';
  if (document.getElementById('filterVerified')) document.getElementById('filterVerified').checked = false;
  if (document.getElementById('sortProducts')) document.getElementById('sortProducts').value = 'new';
  renderMarketplace();
}

function displayProducts(products) {
  document.getElementById('prodCount').innerText = products.length;
  document.getElementById('mpGrid').innerHTML = products.length === 0
    ? '<p style="text-align:center;color:var(--gray-400);padding:40px;">Bu filtrelere uygun ürün bulunamadı.</p>'
    : products.map(p => `
    <div class="prod-card" onclick="showProductDetail('${p.id}')" style="cursor:pointer;">
      <div class="prod-img">
        ${p.verified ? '<div class="prod-badge"><i class="fas fa-check"></i> Onaylı</div>' : ''}
        <button class="fav-btn" data-id="${p.id}" onclick="event.stopPropagation(); toggleFavorite('${p.id}');" style="position:absolute;top:12px;right:12px;background:rgba(255,255,255,.9);border:none;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.1);z-index:2;">${favorites.includes(p.id) ? '<i class="fas fa-heart" style="color:var(--red);"></i>' : '<i class="far fa-heart"></i>'}</button>
        ${p.emoji}
      </div>
      <div class="prod-body">
        <div class="prod-seller"><i class="fas fa-check-circle" style="color:var(--green);font-size:10px;"></i> ${p.seller}</div>
        <div class="prod-title">${p.title}</div>
        <div class="prod-loc"><i class="fas fa-map-marker-alt"></i> ${p.loc}</div>
        <div class="prod-footer">
          <div><div class="prod-price">${p.price.toLocaleString('tr-TR')}₺</div><div class="prod-unit">/ ${p.unit}</div></div>
          <button class="btn btn-gold" style="padding:8px 16px;font-size:13px;" onclick="event.stopPropagation(); alert('Ürün sepete eklendi!')"><i class="fas fa-cart-plus"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

async function showProductDetail(id) {
  try {
    const res = await fetch('/api/products/' + id);
    const p = await res.json();
    const modal = document.getElementById('productModal');
    document.getElementById('productModalContent').innerHTML = `
      <div style="background:linear-gradient(135deg,#f5e6d3,#ffecd2);padding:48px;text-align:center;position:relative;">
        <button onclick="document.getElementById('productModal').style.display='none'" style="position:absolute;top:16px;right:16px;background:rgba(0,0,0,.3);color:#fff;border:none;width:36px;height:36px;border-radius:50%;cursor:pointer;font-size:16px;">✕</button>
        <div style="font-size:80px;margin-bottom:12px;">${p.emoji}</div>
        ${p.verified ? '<div style="display:inline-block;background:var(--green);color:white;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;"><i class="fas fa-check"></i> Onaylı Üretici</div>' : ''}
      </div>
      <div style="padding:32px;">
        <h2 style="font-size:22px;font-weight:800;color:var(--gray-800);margin-bottom:8px;">${p.title}</h2>
        <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px;flex-wrap:wrap;">
          <span style="font-size:28px;font-weight:800;color:var(--honey);">${p.price.toLocaleString('tr-TR')}₺</span>
          <span style="font-size:14px;color:var(--gray-400);">/ ${p.unit}</span>
          <span style="background:var(--gray-50);padding:4px 12px;border-radius:20px;font-size:12px;font-weight:600;">${p.category}</span>
        </div>
        ${p.description ? `<p style="color:var(--gray-600);line-height:1.7;margin-bottom:24px;">${p.description}</p>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:24px;">
          <div style="background:var(--gray-50);padding:14px;border-radius:12px;"><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;font-weight:700;margin-bottom:4px;">Satıcı</div><div style="font-weight:600;">${p.seller}</div></div>
          <div style="background:var(--gray-50);padding:14px;border-radius:12px;"><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;font-weight:700;margin-bottom:4px;">Bölge</div><div style="font-weight:600;">📍 ${p.loc}</div></div>
          <div style="background:var(--gray-50);padding:14px;border-radius:12px;"><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;font-weight:700;margin-bottom:4px;">Kategori</div><div style="font-weight:600;">${p.category}</div></div>
          <div style="background:var(--gray-50);padding:14px;border-radius:12px;"><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;font-weight:700;margin-bottom:4px;">Birim</div><div style="font-weight:600;">${p.unit}</div></div>
        </div>
        <div style="display:flex;gap:12px;">
          <button class="btn-primary" style="flex:1;padding:14px;font-size:15px;" onclick="alert('Satıcıya mesaj gönderildi!')"><i class="fas fa-envelope"></i> Satıcıya Yaz</button>
          <button class="btn btn-gold" style="padding:14px 20px;font-size:15px;" onclick="alert('Ürün sepete eklendi!')"><i class="fas fa-cart-plus"></i></button>
        </div>
      </div>
    `;
    modal.style.display = 'block';
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
  } catch { alert('Ürün detayı yüklenemedi.'); }
}

// ═══════════════════════
// AUTH & INSTAGRAM PROFILE
// ═══════════════════════
let isLogin = true;
let userRole = 'user';
let authToken = localStorage.getItem('authToken') || null;

function toggleAuth() {
  isLogin = !isLogin;
  document.getElementById('authTitle').innerText = isLogin ? 'Hesabınıza Giriş Yapın' : 'Ücretsiz Kayıt Olun';
  document.getElementById('authSub').innerText = isLogin ? 'Yapay zeka araçlarına ve pazar yerine erişin' : 'Arıcılık topluluğuna katılın';
  document.getElementById('authBtn').innerText = isLogin ? 'Giriş Yap' : 'Kayıt Ol';
  document.getElementById('swText').innerText = isLogin ? 'Hesabınız yok mu?' : 'Zaten hesabınız var mı?';
  document.getElementById('swLink').innerText = isLogin ? 'Ücretsiz Kayıt Olun' : 'Giriş Yapın';
  document.getElementById('nameGrp').style.display = isLogin ? 'none' : 'block';
  document.getElementById('regRoles').style.display = isLogin ? 'none' : 'block';
}

function pickRole(r) {
  userRole = r;
  document.getElementById('rUser').classList.toggle('active', r === 'user');
  document.getElementById('rProd').classList.toggle('active', r === 'producer');
}

// Google Sign-In (creates real account on server)
async function googleSignIn() {
  const name = prompt('Google hesabınızla giriş yapılıyor.\n\nGoogle hesap adınızı girin:', 'Arıcı Mehmet');
  if (!name) return;
  const email = name.toLowerCase().replace(/[^a-z0-9]/g, '') + '@gmail.com';
  try {
    // Try login first, then register
    let res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'google-oauth' }) });
    if (!res.ok) {
      res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password: 'google-oauth', role: 'producer' }) });
    }
    const data = await res.json();
    if (data.token) {
      authToken = data.token;
      localStorage.setItem('authToken', authToken);
      loggedInUser = data.user;
      buildInstagramProfile(data.user.name, data.user.email, data.user.role);
    } else { alert(data.error || 'Giriş başarısız'); }
  } catch { alert('Bağlantı hatası'); }
}

async function doAuth(e) {
  e.preventDefault();
  const email = document.getElementById('emailIn').value;
  const password = document.getElementById('passIn').value;
  const name = document.getElementById('nameIn').value || email.split('@')[0];

  try {
    let res;
    if (isLogin) {
      res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    } else {
      res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password, role: userRole }) });
    }
    const data = await res.json();
    if (res.ok && data.token) {
      authToken = data.token;
      localStorage.setItem('authToken', authToken);
      loggedInUser = data.user;
      buildInstagramProfile(data.user.name, data.user.email, data.user.role);
    } else {
      alert(data.error || 'İşlem başarısız');
    }
  } catch { alert('Sunucu bağlantı hatası. Sunucunun çalıştığından emin olun.'); }
}

// Check session on page load
async function checkSession() {
  if (!authToken) return;
  try {
    const res = await fetch('/api/me', { headers: { 'Authorization': 'Bearer ' + authToken } });
    if (res.ok) {
      const data = await res.json();
      loggedInUser = data.user;
      // Navigate to auth page and show profile
      showPage('auth');
      buildInstagramProfile(data.user.name, data.user.email, data.user.role);
    } else {
      localStorage.removeItem('authToken');
      authToken = null;
    }
  } catch { }
}

async function buildInstagramProfile(name, email, role) {
  // Load chat history
  try {
    const res = await fetch('/api/history/' + encodeURIComponent(email));
    savedChatData = await res.json();
  } catch { savedChatData = {}; }
  selectCategory(selectedCategory);

  // Profile data
  const initials = name.substring(0, 2).toUpperCase();
  const handle = '@' + name.toLowerCase().replace(/\s+/g, '');
  const isProducer = role === 'producer';

  // Fill Instagram header
  document.getElementById('igAvatar').innerText = initials;
  document.getElementById('igName').innerHTML = `${name} ${isProducer ? '<i class="fas fa-check-circle ig-verified"></i>' : ''}`;
  document.getElementById('igHandle').innerText = handle;

  // Bio
  document.getElementById('igBio').innerHTML = isProducer
    ? `<p>🐝 Doğal bal üreticisi | Organik arıcılık | Torosların yüksek rakımlarından</p>
       <div class="ig-loc"><i class="fas fa-map-marker-alt"></i> <span>Antalya, Türkiye</span> • <a class="ig-link" href="#">aricilik.ai</a></div>`
    : `<p>🍯 ArıcılıkAI kullanıcısı | Arıcılık meraklısı</p>
       <div class="ig-loc"><i class="fas fa-map-marker-alt"></i> <span>Türkiye</span></div>`;

  // Stats
  document.getElementById('igPosts').innerText = isProducer ? '6' : '0';
  document.getElementById('igFollowers').innerText = isProducer ? '248' : '12';
  document.getElementById('igRating').innerText = isProducer ? '4.9' : '-';
  document.getElementById('igViews').innerText = isProducer ? '1.2K' : '89';

  // Build tab contents
  buildIgProducts();
  buildIgAbout(name, email, role);
  buildIgContact(name, email);
  buildIgAddForm();

  // Update nav link
  const navLinks = document.querySelectorAll('.nav-link');
  navLinks[5].innerHTML = `<i class="fas fa-user-check"></i> ${name}`;

  // Show dashboard
  document.getElementById('authView').style.display = 'none';
  document.getElementById('dashView').style.display = 'block';
  showIgTab('products');
}

// Tab switching
function showIgTab(tab) {
  document.querySelectorAll('.ig-tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.ig-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('igTab' + tab.charAt(0).toUpperCase() + tab.slice(1)).classList.add('active');
  // Highlight correct tab
  const tabNames = ['products', 'about', 'contact', 'add'];
  const idx = tabNames.indexOf(tab);
  if (idx >= 0) document.querySelectorAll('.ig-tab')[idx]?.classList.add('active');
}

// Products grid (Instagram-style)
function buildIgProducts() {
  const myProducts = [
    { emoji: '🍯', name: 'Süzme Çam Balı', price: '350₺', views: 342, likes: 28 },
    { emoji: '🍯', name: 'Kestane Balı (Organic)', price: '1.250₺', views: 518, likes: 45 },
    { emoji: '🍯', name: 'Karakovan Petek Bal', price: '600₺', views: 267, likes: 19 },
    { emoji: '💧', name: 'Saf Propolis Damla', price: '240₺', views: 189, likes: 22 },
    { emoji: '🌼', name: 'Taze Arı Poleni', price: '320₺', views: 156, likes: 14 },
    { emoji: '👑', name: 'Arı Sütü (10g)', price: '180₺', views: 121, likes: 11 }
  ];

  document.getElementById('igTabProducts').innerHTML = `
    <div class="ig-product-grid">
      ${myProducts.map(p => `
        <div class="ig-product">
          <div class="ig-product-emoji">${p.emoji}</div>
          <div class="ig-product-name">${p.name}</div>
          <div class="ig-product-price">${p.price}</div>
          <div class="ig-product-overlay">
            <span><i class="fas fa-heart"></i> ${p.likes}</span>
            <span><i class="fas fa-eye"></i> ${p.views}</span>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// About tab
function buildIgAbout(name, email, role) {
  document.getElementById('igTabAbout').innerHTML = `
    <div class="ig-about">
      <div class="ig-about-grid">
        <div class="ig-about-item"><label>İsim</label><p>${name}</p></div>
        <div class="ig-about-item"><label>E-posta</label><p>${email}</p></div>
        <div class="ig-about-item"><label>Rol</label><p>${role === 'producer' ? '🏪 Üretici' : '👤 Kullanıcı'}</p></div>
        <div class="ig-about-item"><label>Katılım</label><p>Mart 2026</p></div>
        <div class="ig-about-item"><label>Bölge</label><p>📍 Antalya / Toros Dağları</p></div>
        <div class="ig-about-item"><label>Kovan Sayısı</label><p>🐝 120 Kovan</p></div>
        <div class="ig-about-item"><label>AKS No</label><p>07-1234</p></div>
        <div class="ig-about-item"><label>Sertifika</label><p>✅ Organik Üretici</p></div>
      </div>
    </div>
  `;
}

// Contact tab
function buildIgContact(name, email) {
  document.getElementById('igTabContact').innerHTML = `
    <div class="ig-about">
      <h3 style="font-size:18px;font-weight:700;color:var(--gray-800);margin-bottom:16px;">📬 ${name} ile İletişim</h3>
      <div class="ig-about-grid">
        <div class="ig-about-item"><label>E-posta</label><p>📧 ${email}</p></div>
        <div class="ig-about-item"><label>Telefon</label><p>📱 0532 *** ** **</p></div>
        <div class="ig-about-item"><label>Instagram</label><p>📸 @${name.toLowerCase().replace(/\s+/g, '')}</p></div>
        <div class="ig-about-item"><label>WhatsApp</label><p>💬 Satıcıya Sor</p></div>
      </div>
      <div style="margin-top:20px;text-align:center;">
        <button class="ig-btn ig-btn-primary" style="padding:12px 40px;" onclick="alert('Mesaj gönderildi!')"><i class="fas fa-paper-plane"></i> Mesaj Gönder</button>
      </div>
    </div>
  `;
}

// Add listing tab (REAL — posts to server)
function buildIgAddForm() {
  document.getElementById('igTabAdd').innerHTML = `
    <div class="ig-about">
      <h3 style="font-size:18px;font-weight:700;color:var(--gray-800);margin-bottom:16px;">📦 Yeni İlan Oluştur</h3>
      <form id="addListingForm">
        <div class="ig-about-grid">
          <div class="ig-about-item" style="grid-column:1/-1;">
            <label>Ürün Başlığı</label>
            <input id="newTitle" class="form-control" style="margin-top:8px;" placeholder="Örn: Hakiki Kestane Balı 1 Kg" required>
          </div>
          <div class="ig-about-item">
            <label>Kategori</label>
            <select id="newCategory" class="form-control" style="margin-top:8px;">
              <option>Süzme Bal</option><option>Petek Bal</option><option>Propolis</option><option>Polen</option><option>Arı Sütü</option>
            </select>
          </div>
          <div class="ig-about-item">
            <label>Fiyat (₺)</label>
            <input id="newPrice" type="number" class="form-control" style="margin-top:8px;" placeholder="450" required>
          </div>
          <div class="ig-about-item">
            <label>Bölge</label>
            <select id="newRegion" class="form-control" style="margin-top:8px;">
              <option>Karadeniz</option><option>Ege</option><option>Akdeniz</option><option>Doğu Anadolu</option><option>Marmara</option><option>İç Anadolu</option>
            </select>
          </div>
          <div class="ig-about-item">
            <label>Birim</label>
            <input id="newUnit" class="form-control" style="margin-top:8px;" placeholder="1 Kg" value="1 Kg">
          </div>
          <div class="ig-about-item" style="grid-column:1/-1;">
            <label>Açıklama</label>
            <textarea id="newDesc" class="form-control" style="margin-top:8px;" rows="3" placeholder="Ürününüzü detaylı açıklayın..." required></textarea>
          </div>
        </div>
        <div style="text-align:center;margin-top:20px;">
          <button type="submit" class="ig-btn ig-btn-primary" style="padding:14px 48px;font-size:15px;"><i class="fas fa-upload"></i> İlanı Yayınla</button>
        </div>
      </form>
    </div>
  `;
  // Attach submit handler
  document.getElementById('addListingForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!authToken) { alert('Önce giriş yapmalısınız!'); return; }
    const body = {
      title: document.getElementById('newTitle').value,
      category: document.getElementById('newCategory').value,
      price: document.getElementById('newPrice').value,
      region: document.getElementById('newRegion').value,
      unit: document.getElementById('newUnit').value,
      description: document.getElementById('newDesc').value
    };
    try {
      const res = await fetch('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken }, body: JSON.stringify(body) });
      const data = await res.json();
      if (res.ok) {
        alert('İlan başarıyla eklendi! ✅\n' + data.title);
        this.reset();
        showIgTab('products');
        // Refresh profile products
        buildIgProducts();
      } else { alert(data.error || 'İlan eklenirken hata oluştu'); }
    } catch { alert('Sunucu bağlantı hatası'); }
  });
}

async function doLogout() {
  try {
    if (authToken) await fetch('/api/logout', { method: 'POST', headers: { 'Authorization': 'Bearer ' + authToken } });
  } catch { }
  authToken = null;
  localStorage.removeItem('authToken');
  loggedInUser = null;
  savedChatData = {};
  chatHistory = [];
  document.getElementById('authView').style.display = 'block';
  document.getElementById('dashView').style.display = 'none';
  document.querySelectorAll('.nav-link')[5].innerHTML = '<i class="fas fa-user"></i> Giriş';
  selectCategory(selectedCategory);
}

// ═══════════════════════
// AGENT WEEKLY ARTICLES
// ═══════════════════════
let agentLoaded = false;

async function loadAgentArticles() {
  if (agentLoaded) return;
  try {
    const res = await fetch('/api/agent/articles');
    const data = await res.json();
    renderAgentArticles(data);
    agentLoaded = true;
  } catch {
    document.getElementById('agentGrid').innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:40px;">Makaleler yüklenemedi.</p>';
  }
}

async function generateArticles() {
  const grid = document.getElementById('agentGrid');
  const label = document.getElementById('agentWeekLabel');
  label.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Claude AI makaleleri üretiyor...';
  grid.innerHTML = '<div style="text-align:center;padding:60px;"><div class="typing-indicator active" style="display:inline-flex;"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div><p style="color:var(--gray-400);margin-top:12px;">Yapay zeka editörümüz yeni makaleler hazırlıyor...</p></div>';

  try {
    const res = await fetch('/api/agent/generate', { method: 'POST' });
    const data = await res.json();
    renderAgentArticles(data);
    agentLoaded = true;
  } catch {
    label.innerText = 'Hata oluştu';
  }
}

function renderAgentArticles(data) {
  const grid = document.getElementById('agentGrid');
  const label = document.getElementById('agentWeekLabel');

  const genDate = data.generatedAt ? new Date(data.generatedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  label.innerHTML = `<i class="fas fa-calendar-week" style="color:var(--honey);"></i> Hafta: <strong>${data.weekId || ''}</strong> • ${genDate} ${data.mode === 'claude' ? '<span style="color:var(--green);">• Claude AI ile üretildi</span>' : ''}`;

  grid.innerHTML = data.articles.map(a => `
    <div class="agent-card">
      <div class="agent-card-header">
        <span class="agent-emoji">${a.emoji || '📰'}</span>
        <span class="agent-cat">${a.category}</span>
        <span class="agent-time"><i class="fas fa-clock"></i> ${a.readTime}</span>
      </div>
      <h3 class="agent-title">${a.title}</h3>
      <p class="agent-summary">${a.summary}</p>
      <div class="agent-tags">${(a.tags || []).map(t => `<span class="agent-tag">#${t}</span>`).join('')}</div>
      <div class="agent-source">
        <i class="fas fa-link"></i>
        <a href="${a.sourceUrl}" target="_blank" rel="noopener">${a.source}</a>
      </div>
      <div class="agent-date"><i class="fas fa-calendar-alt"></i> ${a.date ? new Date(a.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</div>
    </div>
  `).join('');
}

// ═══════════════════════
// GLOBAL SEARCH
// ═══════════════════════
let searchTimeout = null;

function globalSearchHandler(query) {
  clearTimeout(searchTimeout);
  const box = document.getElementById('searchResults');
  if (!query || query.length < 2) { box.style.display = 'none'; return; }
  searchTimeout = setTimeout(async () => {
    let results = [];
    // Search articles (client-side)
    const q = query.toLowerCase();
    const articleResults = articles.filter(a => a.title.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q) || a.cat.toLowerCase().includes(q));
    articleResults.forEach(a => results.push({ type: 'article', title: a.title, sub: a.cat + ' • ' + a.time + ' okuma', id: a.id }));
    // Search products (API)
    try {
      const res = await fetch('/api/products');
      const prods = await res.json();
      const prodResults = prods.filter(p => p.title.toLowerCase().includes(q) || p.seller.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
      prodResults.forEach(p => results.push({ type: 'product', title: p.title, sub: p.seller + ' • ' + p.price.toLocaleString('tr-TR') + '₺', id: p.id }));
    } catch { }

    if (results.length === 0) {
      box.innerHTML = '<div style="padding:24px;text-align:center;color:var(--gray-400);font-size:14px;">Sonuç bulunamadı</div>';
    } else {
      box.innerHTML = results.map(r => `
        <div onclick="${r.type === 'article' ? `navigate('knowledge'); setTimeout(()=>showArticle(${r.id}),100)` : `navigate('marketplace'); setTimeout(()=>showProductDetail('${r.id}'),100)`}; document.getElementById('searchResults').style.display='none'; document.getElementById('globalSearch').value='';"
          style="padding:12px 16px;cursor:pointer;border-bottom:1px solid var(--gray-50);display:flex;align-items:center;gap:12px;transition:background .2s;" onmouseover="this.style.background='var(--gray-50)'" onmouseout="this.style.background='transparent'">
          <i class="fas ${r.type === 'article' ? 'fa-book' : 'fa-store'}" style="color:${r.type === 'article' ? 'var(--honey)' : 'var(--green)'};font-size:14px;width:20px;"></i>
          <div><div style="font-weight:600;font-size:14px;">${r.title}</div><div style="font-size:12px;color:var(--gray-400);">${r.sub}</div></div>
        </div>
      `).join('');
    }
    box.style.display = 'block';
  }, 300);
}

// ═══════════════════════
// FAVORITES
// ═══════════════════════
let favorites = JSON.parse(localStorage.getItem('aricilik_favorites') || '[]');

function toggleFavorite(productId) {
  const idx = favorites.indexOf(productId);
  if (idx > -1) { favorites.splice(idx, 1); }
  else { favorites.push(productId); }
  localStorage.setItem('aricilik_favorites', JSON.stringify(favorites));
  updateFavBadge();
  // Update heart icon in the current view
  document.querySelectorAll(`.fav-btn[data-id="${productId}"]`).forEach(btn => {
    btn.innerHTML = favorites.includes(productId) ? '<i class="fas fa-heart" style="color:var(--red);"></i>' : '<i class="far fa-heart"></i>';
  });
}

function updateFavBadge() {
  const badge = document.getElementById('favCount');
  if (badge) {
    if (favorites.length > 0) {
      badge.style.display = 'flex';
      badge.innerText = favorites.length;
    } else {
      badge.style.display = 'none';
    }
  }
}

async function showFavorites() {
  const modal = document.getElementById('favoritesModal');
  const content = document.getElementById('favoritesContent');
  if (favorites.length === 0) {
    content.innerHTML = '<div style="text-align:center;padding:32px;color:var(--gray-400);"><i class="far fa-heart" style="font-size:48px;margin-bottom:16px;display:block;"></i><p>Henüz favori ürününüz yok</p><p style="font-size:13px;">Ürün kartlarındaki ❤ butonuna tıklayarak favorilere ekleyebilirsiniz.</p></div>';
  } else {
    try {
      const res = await fetch('/api/products');
      const allProds = await res.json();
      const favProds = allProds.filter(p => favorites.includes(p.id));
      content.innerHTML = favProds.length === 0
        ? '<p style="text-align:center;color:var(--gray-400);padding:20px;">Favori ürünler bulunamadı.</p>'
        : favProds.map(p => `
        <div style="display:flex;align-items:center;gap:16px;padding:16px;border:1px solid var(--gray-100);border-radius:12px;margin-bottom:12px;cursor:pointer;" onclick="document.getElementById('favoritesModal').style.display='none'; navigate('marketplace'); setTimeout(()=>showProductDetail('${p.id}'),200);">
          <div style="font-size:36px;">${p.emoji}</div>
          <div style="flex:1;">
            <div style="font-weight:700;font-size:15px;">${p.title}</div>
            <div style="font-size:13px;color:var(--gray-400);">${p.seller} • ${p.loc}</div>
            <div style="font-weight:800;color:var(--honey);margin-top:4px;">${p.price.toLocaleString('tr-TR')}₺</div>
          </div>
          <button onclick="event.stopPropagation(); toggleFavorite('${p.id}'); showFavorites();" style="background:none;border:none;cursor:pointer;font-size:20px;color:var(--red);"><i class="fas fa-heart"></i></button>
        </div>
      `).join('');
    } catch { content.innerHTML = '<p style="color:var(--red);text-align:center;">Yüklenemedi.</p>'; }
  }
  modal.style.display = 'block';
  modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
}

// ═══════════════════════
// INIT
// ═══════════════════════
window.onload = async function () {
  buildCatGrid();
  buildKBSidebar();
  renderKBArticles();
  renderMarketplace();
  checkAPI();
  updateFavBadge();
  await checkSession();
};
