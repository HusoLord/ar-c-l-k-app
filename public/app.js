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
// MARKETPLACE
// ═══════════════════════
const products = [
  { id: 1, title: 'Hakiki Karadeniz Kestane Balı', seller: 'Rize Petekleri', loc: 'Rize / İkizdere', price: '1.250', unit: '1 Kg', emoji: '🍯', verified: true },
  { id: 2, title: 'Ege Çam Balı (Salgı) - Ödüllü', seller: 'Muğla Arıcılık', loc: 'Muğla / Marmaris', price: '450', unit: '1 Kg', emoji: '🍯', verified: true },
  { id: 3, title: 'Erzurum Kır Çiçek Balı', seller: 'Dadaş Arıcı', loc: 'Erzurum / Palandöken', price: '600', unit: '1 Kg', emoji: '🌻', verified: true },
  { id: 4, title: 'Saf Propolis Damla 30ml', seller: 'Toroslar Apiterapi', loc: 'Antalya / Toros Dağları', price: '240', unit: '30 ml', emoji: '💧', verified: true },
  { id: 5, title: 'Karakovan Petek Bal (Organik)', seller: 'Bitlis Balcısı', loc: 'Bitlis / Hizan', price: '850', unit: '1 Kg', emoji: '📦', verified: true },
  { id: 6, title: 'Taze Yaş Polen (Arı Ekmeği)', seller: 'Hasat Evi', loc: 'Balıkesir / Kazdağları', price: '320', unit: '500 gr', emoji: '🌼', verified: false }
];

function renderMarketplace() {
  document.getElementById('mpGrid').innerHTML = products.map(p => `
    <div class="prod-card">
      <div class="prod-img">
        ${p.verified ? '<div class="prod-badge"><i class="fas fa-check"></i> Onaylı</div>' : ''}
        ${p.emoji}
      </div>
      <div class="prod-body">
        <div class="prod-seller"><i class="fas fa-check-circle" style="color:var(--green);font-size:10px;"></i> ${p.seller}</div>
        <div class="prod-title">${p.title}</div>
        <div class="prod-loc"><i class="fas fa-map-marker-alt"></i> ${p.loc}</div>
        <div class="prod-footer">
          <div><div class="prod-price">${p.price}₺</div><div class="prod-unit">/ ${p.unit}</div></div>
          <button class="btn btn-gold" style="padding:8px 16px;font-size:13px;" onclick="alert('Ürün sepete eklendi!')"><i class="fas fa-cart-plus"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

// ═══════════════════════
// AUTH & DASHBOARD
// ═══════════════════════
let isLogin = true;
let userRole = 'user';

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

async function doAuth(e) {
  e.preventDefault();
  const email = document.getElementById('emailIn').value;
  const name = document.getElementById('nameIn').value || email.split('@')[0];
  if (!isLogin && (email.includes('uretici') || email.includes('pro'))) userRole = 'producer';
  if (isLogin) userRole = email.includes('uretici') || email.includes('pro') ? 'producer' : 'user';

  // Kullanıcı bilgilerini kaydet
  loggedInUser = { email, name, role: userRole };

  const initials = name.substring(0, 2).toUpperCase();
  document.getElementById('dAvatar').innerText = initials;
  document.getElementById('dName').innerText = name;
  document.getElementById('dEmail').innerText = email;
  document.getElementById('dBadge').innerText = userRole === 'producer' ? 'Üretici' : 'Kullanıcı';

  // Sunucudan chat geçmişini yükle
  try {
    const res = await fetch('/api/history/' + encodeURIComponent(email));
    savedChatData = await res.json();
    console.log('💾 Chat geçmişi yüklendi:', Object.keys(savedChatData).length, 'kategori');
  } catch { savedChatData = {}; }

  // Mevcut kategorinin geçmişini chat'e yükle
  selectCategory(selectedCategory);

  // Build menu
  const menu = document.getElementById('dMenu');
  if (userRole === 'producer') {
    menu.innerHTML = `
      <button class="ds-menu-item active" onclick="showPanel('overview')"><i class="fas fa-home"></i> Genel Bakış</button>
      <button class="ds-menu-item" onclick="showPanel('profile')"><i class="fas fa-store"></i> Üretici Profili</button>
      <button class="ds-menu-item" onclick="showPanel('products')"><i class="fas fa-box-open"></i> Aktif İlanlarım</button>
      <button class="ds-menu-item" onclick="showPanel('add')"><i class="fas fa-plus-circle"></i> Yeni İlan Ekle</button>
      <button class="ds-menu-item" style="color:var(--red);" onclick="doLogout()"><i class="fas fa-sign-out-alt" style="color:var(--red);"></i> Çıkış</button>
    `;
    buildDashPanels();
  } else {
    menu.innerHTML = `
      <button class="ds-menu-item active" onclick="showChatHistory()"><i class="fas fa-robot"></i> AI Soru Geçmişim</button>
      <button class="ds-menu-item"><i class="fas fa-heart"></i> Favori İlanlar</button>
      <button class="ds-menu-item" style="color:var(--red);" onclick="doLogout()"><i class="fas fa-sign-out-alt" style="color:var(--red);"></i> Çıkış</button>
    `;
    showChatHistory();
  }

  // Update nav link
  const navLinks = document.querySelectorAll('.nav-link');
  navLinks[5].innerHTML = `<i class="fas fa-user-check"></i> ${name}`;

  document.getElementById('authView').style.display = 'none';
  document.getElementById('dashView').style.display = 'block';
}

function showChatHistory() {
  const panel = document.getElementById('dashPanels');
  const totalMsgs = Object.values(savedChatData).reduce((sum, msgs) => sum + msgs.length, 0);
  const catCount = Object.keys(savedChatData).length;

  if (totalMsgs === 0) {
    panel.innerHTML = '<div class="panel active"><h2 class="panel-title">AI Soru Geçmişim</h2><p style="color:var(--gray-400);">Henüz sorulan soru yok. AI Asistanı kullanarak başlayın!</p></div>';
    return;
  }

  let html = `<div class="panel active">
      <h2 class="panel-title">AI Soru Geçmişim</h2>
      <p class="panel-sub">${catCount} kategoride ${Math.floor(totalMsgs / 2)} sohbet kaydedildi.</p>
      <div style="display:grid;gap:12px;margin-top:16px;">`;

  for (const [catId, msgs] of Object.entries(savedChatData)) {
    const cat = categories.find(c => c.id === catId);
    const catName = cat ? cat.name : catId;
    const userMsgs = msgs.filter(m => m.role === 'user');
    const lastMsg = userMsgs[userMsgs.length - 1];
    const lastTime = lastMsg?.ts ? new Date(lastMsg.ts).toLocaleString('tr-TR') : '';

    html += `
        <div style="border:1px solid var(--gray-200);border-radius:var(--radius);padding:16px;cursor:pointer;transition:all .2s;" 
             onmouseover="this.style.borderColor='var(--honey)'" onmouseout="this.style.borderColor='var(--gray-200)'"
             onclick="navigate('chat'); selectCategory('${catId}');">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>🐝 ${catName}</strong>
            <span style="font-size:11px;color:var(--gray-400);">${lastTime}</span>
          </div>
          <div style="font-size:13px;color:var(--gray-500);margin-top:4px;">${userMsgs.length} soru soruldu</div>
          <div style="font-size:12px;color:var(--gray-400);margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Son: ${lastMsg?.content?.substring(0, 80) || ''}...</div>
        </div>`;
  }

  html += '</div></div>';
  panel.innerHTML = html;
}

function buildDashPanels() {
  document.getElementById('dashPanels').innerHTML = `
    <div class="panel active" id="p-overview">
      <h2 class="panel-title">Genel Bakış</h2>
      <p class="panel-sub">Pazar yeri istatistikleriniz.</p>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon">📦</div><div><div class="stat-val">3</div><div class="stat-label">Aktif İlan</div></div></div>
        <div class="stat-card"><div class="stat-icon">👁️</div><div><div class="stat-val">1,248</div><div class="stat-label">Görüntülenme</div></div></div>
        <div class="stat-card"><div class="stat-icon">⭐</div><div><div class="stat-val">4.9</div><div class="stat-label">Puan</div></div></div>
      </div>
    </div>
    <div class="panel" id="p-profile">
      <h2 class="panel-title">Üretici Profil Bilgileri</h2>
      <p class="panel-sub">Müşterilerinize gösterilecek bilgileriniz.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
        <div class="form-group"><label>Mağaza Adı</label><input class="form-control" value="Toroslar Doğal Bal"></div>
        <div class="form-group"><label>Bölge</label><input class="form-control" value="Antalya / Toros Dağları"></div>
        <div class="form-group" style="grid-column:1/-1;"><label>Hakkında</label><textarea class="form-control" rows="3">20 yıldır Torosların yüksek rakımlarında gezginci arıcılık yapıyoruz.</textarea></div>
        <div class="form-group"><label>Kovan Sayısı</label><input type="number" class="form-control" value="120"></div>
        <div class="form-group"><label>AKS No</label><input class="form-control" value="07-1234"></div>
      </div>
      <div style="text-align:right;margin-top:16px;"><button class="btn-primary" style="width:auto;padding:12px 32px;" onclick="alert('Profil güncellendi!')">Kaydet</button></div>
    </div>
    <div class="panel" id="p-products">
      <h2 class="panel-title">Aktif İlanlarım</h2>
      <p class="panel-sub">Pazar yerinde yayında olan ürünleriniz.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
        <div style="border:1px solid var(--gray-200);border-radius:var(--radius);padding:20px;display:flex;gap:16px;">
          <div style="font-size:40px;">🍯</div>
          <div><div style="font-weight:700;">Süzme Çam Balı (1 Kg)</div><div style="font-size:20px;font-weight:800;color:var(--honey-dark);">350₺</div><div style="font-size:11px;background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:10px;display:inline-block;margin-top:4px;">Yayında</div></div>
        </div>
        <div style="border:1px solid var(--gray-200);border-radius:var(--radius);padding:20px;display:flex;gap:16px;">
          <div style="font-size:40px;">🍯</div>
          <div><div style="font-weight:700;">Karakovan Petek Balı</div><div style="font-size:20px;font-weight:800;color:var(--honey-dark);">600₺</div><div style="font-size:11px;background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:10px;display:inline-block;margin-top:4px;">Yayında</div></div>
        </div>
      </div>
    </div>
    <div class="panel" id="p-add">
      <h2 class="panel-title">Yeni İlan Oluştur</h2>
      <p class="panel-sub">Pazar yerine yeni ürün ekleyin.</p>
      <form onsubmit="event.preventDefault(); alert('İlan eklendi!'); showPanel('products');">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
          <div class="form-group" style="grid-column:1/-1;"><label>Ürün Başlığı</label><input class="form-control" placeholder="Örn: Hakiki Kestane Balı 1 Kg" required></div>
          <div class="form-group"><label>Kategori</label><select class="form-control"><option>Süzme Bal</option><option>Petek Bal</option><option>Propolis</option><option>Polen</option><option>Arı Sütü</option></select></div>
          <div class="form-group"><label>Fiyat (TL)</label><input type="number" class="form-control" required></div>
          <div class="form-group" style="grid-column:1/-1;"><label>Açıklama</label><textarea class="form-control" rows="3" required></textarea></div>
        </div>
        <div style="text-align:right;margin-top:20px;"><button type="submit" class="btn-primary" style="width:auto;padding:14px 40px;">İlanı Yayınla</button></div>
      </form>
    </div>
  `;
}

function showPanel(id) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.ds-menu-item').forEach(m => m.classList.remove('active'));
  document.getElementById('p-' + id).classList.add('active');
  event.currentTarget.classList.add('active');
}

function doLogout() {
  loggedInUser = null;
  savedChatData = {};
  chatHistory = [];
  document.getElementById('authView').style.display = 'block';
  document.getElementById('dashView').style.display = 'none';
  document.querySelectorAll('.nav-link')[5].innerHTML = '<i class="fas fa-user"></i> Giriş';
  selectCategory(selectedCategory); // Sohbet alanını sıfırla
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
// INIT
// ═══════════════════════
window.onload = function () {
  buildCatGrid();
  buildKBSidebar();
  renderKBArticles();
  renderMarketplace();
  checkAPI();
};
