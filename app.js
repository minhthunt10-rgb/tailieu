/* Kho tài liệu xem online – Grow with English · Ms. Minh Thư */
// Dán link Web app Apps Script vào đây (…/exec). Để trống = chế độ thử với dữ liệu mẫu.
var API_URL = 'https://script.google.com/macros/s/AKfycbykC4POgi3cmzLAL2wHT6in32hzttyvp74-4ZzrvlxKE8WoFrKxnzG8Eyl--MJkCEo4pA/exec';

(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KHOA_PHIEN = 'gwe-xem-tai-lieu-phien';
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  var phien = null;        // {token, ten, goi:[{id,ten}], hetHan}
  var duong = [];          // [{id, ten}] thư mục đang mở
  var xem = null;          // trạng thái trang xem
  var CHE_DO_THU = !API_URL || (location.hostname === 'localhost' && /[?&]thu\b/.test(location.search));

  // ---------- Lưu phiên ----------
  var KHOA_EMAIL = 'gwe-xem-tai-lieu-email';
  function luuPhien() { try { localStorage.setItem(KHOA_PHIEN, JSON.stringify(phien)); } catch (e) {} }
  function docPhien() {
    try { var p = JSON.parse(localStorage.getItem(KHOA_PHIEN)); if (p && p.email && p.hetHan > Date.now()) return p; } catch (e) {}
    return null;
  }
  function xoaPhien() { phien = null; try { localStorage.removeItem(KHOA_PHIEN); sessionStorage.removeItem(KHOA_PHIEN); } catch (e) {} }

  // ---------- Gọi máy chủ ----------
  function goi(yc) {
    if (CHE_DO_THU) return mayChuThu(yc);
    return fetch(API_URL, { method: 'POST', body: JSON.stringify(yc) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) throw new Error(d.loi || 'Có lỗi xảy ra.');
        return d;
      });
  }
  // Tải file có báo tiến độ (số MB đã nhận)
  function taiFile(yc, baoTienDo) {
    if (CHE_DO_THU) return mayChuThu(yc);
    return fetch(API_URL, { method: 'POST', body: JSON.stringify(yc) }).then(function (r) {
      if (!r.body || !r.body.getReader || !window.TextDecoder) return r.json();
      var doc = r.body.getReader(), giai = new TextDecoder(), phan = [], da = 0;
      function buoc() {
        return doc.read().then(function (x) {
          if (x.done) { phan.push(giai.decode()); return JSON.parse(phan.join('')); }
          da += x.value.length;
          phan.push(giai.decode(x.value, { stream: true }));
          baoTienDo(da);
          return buoc();
        });
      }
      return buoc();
    }).then(function (d) {
      if (!d.ok) throw new Error(d.loi || 'Có lỗi xảy ra.');
      return d;
    });
  }
  var boNhoFile = {};   // id → bản PDF đã giải mã, mở lại trong phiên không phải tải lại
  var thuTuNho = [];

  function xuLyLoi(err) {
    var m = String(err && err.message || err);
    if (m === 'HET_PHIEN' || m === 'MAY_KHAC' || m === 'HET_QUYEN') {
      xoaPhien(); xoaKho();
      dongXem();
      hienMan('manDangNhap'); veBuoc('email');
      $('loiDangNhap').textContent = {
        MAY_KHAC: 'Email này vừa đăng nhập ở máy khác, nên máy này đã bị thoát.',
        HET_QUYEN: 'Quyền xem của email này đã bị thu hồi hoặc hết hạn.',
        HET_PHIEN: 'Phiên xem đã hết hạn, bạn đăng nhập lại nhé.'
      }[m];
      return;
    }
    if (m === 'CAN_PIN') {   // hết giờ mở gói hoặc mật khẩu gói vừa đổi → hỏi lại
      dongXem(); hienMan('manThuVien');
      var goi0 = duong[0] || phien.goi[0]; duong = [];
      hoiPin(goi0);
      return;
    }
    if (/Failed to fetch|NetworkError/i.test(m)) m = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    thongBao(m);
  }

  // ---------- Giao diện chung ----------
  function hienMan(id) {
    ['manDangNhap', 'manThuVien', 'manXem'].forEach(function (m) { $(m).hidden = m !== id; });
  }
  var henGio;
  function thongBao(chu) {
    var t = $('thongBao'); t.textContent = chu; t.hidden = false;
    clearTimeout(henGio); henGio = setTimeout(function () { t.hidden = true; }, 3500);
  }
  function el(tag, cls, chu) { var e = document.createElement(tag); if (cls) e.className = cls; if (chu != null) e.textContent = chu; return e; }

  // ---------- Đăng nhập ----------
  function veBuoc() { setTimeout(function () { ($('oEmail').value ? $('oMatKhau') : $('oEmail')).focus(); }, 50); }
  function loiChu(err) { return String(err && err.message || err).replace(/Failed to fetch|NetworkError.*/, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'); }
  $('formDangNhap').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('oEmail').value.trim().toLowerCase(), mk = $('oMatKhau').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('loiDangNhap').textContent = 'Hãy nhập đúng địa chỉ email.'; return; }
    if (!mk.trim()) { $('loiDangNhap').textContent = 'Hãy nhập mật khẩu.'; return; }
    $('nutVao').disabled = true; $('nutVao').textContent = 'Đang kiểm tra…'; $('loiDangNhap').textContent = '';
    goi({ viec: 'dangNhap', email: email, matKhau: mk }).then(function (d) {
      phien = { token: d.token, ten: d.ten, email: d.email, goi: d.goi, hetHan: d.hetHan };
      luuPhien();
      try { localStorage.setItem(KHOA_EMAIL, email); } catch (e) {}
      $('oMatKhau').value = ''; $('oMatKhau').type = 'password'; $('nutHienMk').textContent = 'Hiện';
      vaoThuVien();
    }).catch(function (err) {
      $('loiDangNhap').textContent = loiChu(err);
    }).then(function () { $('nutVao').disabled = false; $('nutVao').textContent = 'Vào xem tài liệu'; });
  });
  $('nutHienMk').onclick = function () {
    var an = $('oMatKhau').type === 'password';
    $('oMatKhau').type = an ? 'text' : 'password';
    this.textContent = an ? 'Ẩn' : 'Hiện';
  };
  try { $('oEmail').value = localStorage.getItem(KHOA_EMAIL) || ''; } catch (e) {}

  $('nutThoat').addEventListener('click', function () {
    if (phien) goi({ viec: 'dangXuat', token: phien.token }).catch(function () {});
    xoaPhien(); duong = []; boNhoFile = {}; thuTuNho = []; xoaKho();
    hienMan('manDangNhap'); veBuoc('email');
  });

  // ---------- Thư viện ----------
  function vaoThuVien() {
    $('tenNguoiXem').textContent = phien.ten || phien.email;
    $('chuDau').textContent = (phien.ten || phien.email).charAt(0).toUpperCase();
    hienMan('manThuVien');
    duong = [];
    if (phien.goi.length === 1) moThuMuc(phien.goi[0], true); else veGoc();
  }

  // Mở lại trang bằng phiên cũ: hỏi máy chủ danh sách gói hiện tại (gói mới thêm tự hiện, khỏi đăng nhập lại)
  function lamMoiGoi() {
    var token = phien.token;
    goi({ viec: 'kiemPhien', token: token }).then(function (d) {
      if (!phien || phien.token !== token || !d.goi || !d.goi.length) return;
      if (JSON.stringify(d.goi) === JSON.stringify(phien.goi)) return;
      phien.goi = d.goi; luuPhien();
      if (duong.length) veDuongDan(); else veGoc();
    }).catch(function (err) {
      if (phien && phien.token === token && /^(HET_PHIEN|MAY_KHAC|HET_QUYEN)$/.test(err.message)) xuLyLoi(err);
    });
  }

  // ---------- Mở tài liệu theo mã (link từ nhà sách: ?ma=HK12D1) – KHÔNG cần đăng nhập ----------
  // Máy chủ chỉ mở file trong kho có tên BẮT ĐẦU bằng mã, ví dụ "HK12D1 - Đề ôn HKI lớp 12 số 1 (HS)".
  var maCanTim = (function () {
    var m = /[?&#]ma=([^&#]+)/.exec(location.search + location.hash), ma = '';
    if (m) { try { ma = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { ma = m[1]; } }
    return ma.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 30);
  })();
  var NHA_SACH = 'https://nhasach.msminhthu.com/';
  function moTheoMa(ma) {
    moTaiLieu({ id: 'ma:' + ma, ten: 'Tài liệu mã ' + ma, theoMa: ma });
  }

  function veDuongDan() {
    var nav = $('duongDan'); nav.innerHTML = '';
    var mucs = [{ ten: 'Trang chính', goc: true }].concat(duong);
    if (phien.goi.length === 1) mucs.shift();
    mucs.forEach(function (m, i) {
      if (i) nav.appendChild(el('span', 'cham', '›'));
      if (i === mucs.length - 1) { nav.appendChild(el('span', 'hien-tai', tenTM(m.ten))); return; }
      var b = el('button', '', tenTM(m.ten));
      b.onclick = function () {
        if (m.goc) { duong = []; veGoc(); return; }
        var vt = duong.indexOf(m); duong = duong.slice(0, vt); moThuMuc(m);
      };
      nav.appendChild(b);
    });
  }

  // ---------- Hình vẽ nét (SVG cố định, không lấy từ dữ liệu) ----------
  var HINH = {
    thuMuc: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tuVung: '<path d="M4 5.5A1.5 1.5 0 0 1 5.500 4H11v15H5.500A1.500 1.500 0 0 0 4 20.500zM20 5.500A1.500 1.500 0 0 0 18.500 4H13v15h5.500a1.500 1.500 0 0 1 1.500 1.500z"/>',
    nguPhap: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
    suaDe: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 13l2 2 4-4"/>',
    kiemTra: '<path d="M8 5H6v16h12V5h-2M9 3h6v4H9zM9 12h6M9 16h4"/>',
    onTap: '<path d="M4 12a8 8 0 1 1 2.500 5.800M4 12l-1.500-2.500M4 12l2.800-1.200M12 8v4.500l3 1.800"/>',
    nghe: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>',
    noi: '<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>',
    chieu: '<path d="M3 4h18M5 4v11h14V4M12 15v3M8.500 21l3.500-3 3.500 3M10.500 7.500v4l3.500-2z"/>',
    tep: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    the: '<path d="M12 3l9 4.500-9 4.500-9-4.500zM6 10v5c0 1.500 3 3 6 3s6-1.500 6-3v-5M21 7.500V14"/>',
    mui: '<path d="M9 5l7 7-7 7"/>'
  };
  function hinh(ten, cls) { var x = el('span', 'hinh ' + (cls || '')); x.setAttribute('aria-hidden', 'true'); x.innerHTML = '<svg viewBox="0 0 24 24">' + HINH[ten] + '</svg>'; return x; }

  // ---------- Xếp nhóm thư mục ----------
  var soSanh = function (x, y) { return x.localeCompare(y, 'vi', { numeric: true, sensitivity: 'base' }); };
  function khoi(ten) { var m = /^KH[ỐO]I\s*(\d+)$/i.exec(ten.trim().normalize('NFC')); return m ? +m[1] : 0; }
  function unit(ten) { var m = /^(UNIT|QUYỂN|TẬP|TUẦN)\s*(\d+)$/i.exec(ten.trim().normalize('NFC')); return m ? m[2] : ''; }
  var LOAI_TM = [   // tên thư mục → hình, màu, câu mô tả
    [/LẤY GỐC/, 'nguPhap', 'cam', 'Bài giảng cho người mất gốc'], [/^TỪ VỰNG$/, 'tuVung', 'xanh', 'Bài giảng từ vựng theo Unit'], [/^NGỮ PHÁP$/, 'nguPhap', 'lam', 'Bài giảng ngữ pháp theo Unit'],
    [/^BÀI KIỂM TRA$/, 'kiemTra', 'do', 'Sửa bài kiểm tra theo Unit'], [/^SỬA ĐỀ$/, 'suaDe', 'cam', 'Sửa đề thi chi tiết từng câu'], [/^ÔN TẬP$/, 'onTap', 'tim', 'Ôn tập giữa kì, cuối kì'],
    [/^LISTENING$/, 'nghe', 'lam', 'Kỹ năng nghe'], [/^SPEAKING$/, 'noi', 'cam', 'Kỹ năng nói'], [/^READING$/, 'tuVung', 'xanh', 'Kỹ năng đọc'], [/^WRITING$/, 'nguPhap', 'tim', 'Kỹ năng viết'],
    [/^IELTS$/, 'the', 'lam', 'Nghe, nói, đọc, viết'], [/^FCE$/, 'the', 'tim', 'Từ vựng FCE theo quyển'], [/TRÌNH CHIẾU/, 'chieu', 'xanh', 'Slide bài giảng và sửa bài'], [/ĐÁP ÁN/, 'suaDe', 'do', ''], [/CUỐI HK/, 'onTap', 'tim', '']
  ];
  function kieu(ten) { var t = ten.trim().toUpperCase().normalize('NFC'); for (var i = 0; i < LOAI_TM.length; i++) if (LOAI_TM[i][0].test(t)) return LOAI_TM[i]; return [null, 'thuMuc', 'cam', '']; }
  // tên thư mục IN HOA của các mục quen thuộc → viết thường cho dễ đọc; tên khác giữ nguyên
  function tenTM(ten) {
    var k = khoi(ten), t = ten.trim(); if (k) return 'Khối ' + k;
    if (t !== t.toUpperCase() || !(kieu(t)[0] || unit(t)) || /HK|KTRA|IELTS|FCE/.test(t)) return t;
    return t.charAt(0) + t.slice(1).toLowerCase();
  }
  function thuTu(ten) { var t = ten.trim().toUpperCase().normalize('NFC'), i = ['TỪ VỰNG', 'NGỮ PHÁP', 'BÀI KIỂM TRA', 'SỬA ĐỀ', 'ÔN TẬP'].indexOf(t); return i < 0 ? 9 : i; }
  function nhom(ten, ds, cls) {
    var s = el('section', 'nhom'); if (ten) s.appendChild(el('h2', '', ten));
    var l = el('div', 'luoi ' + (cls || '')); ds.forEach(function (x) { l.appendChild(x); }); s.appendChild(l); return s;
  }
  function dauTrang(ten, phu) { $('tenThuMuc').textContent = ten; $('phuThuMuc').textContent = phu || ''; }

  function veGoc() {
    veDuongDan(); dauTrang('Kho tài liệu', phien.goi.length + ' gói tài liệu Ms đã mở cho bạn');
    var ds = $('danhSach'); ds.innerHTML = '';
    ds.appendChild(nhom('', phien.goi.map(function (g) { return theThuMuc(g, 'Gói tài liệu', true); })));
    datTim(phien.goi.length);
  }

  function theThuMuc(tm, phu, laGoi) {
    var k = khoi(tm.ten), u = unit(tm.ten), loai = kieu(tm.ten), b = el('button', k ? 'the khoi' : 'the'), o, c = el('span', 'chu');
    if (k || u) { o = el('span', 'so', k || u); } else o = hinh(loai[1], 'nen ' + loai[2]);
    b.appendChild(o);
    c.appendChild(el('b', '', tenTM(tm.ten)));
    if (!k) c.appendChild(el('small', '', loai[3] || phu || 'Thư mục'));
    b.appendChild(c); b.appendChild(hinh('mui', 'mui'));
    b.dataset.tim = boDau(tm.ten);
    b.onclick = function () { moThuMuc(tm, laGoi); };
    return b;
  }

  // ---------- Tìm trong thư mục đang mở ----------
  function boDau(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function datTim(n) { $('oTim').value = ''; $('hopTim').hidden = n < 7; $('khongThay').hidden = true; }
  $('oTim').addEventListener('input', function () {
    var tu = boDau(this.value).split(/\s+/).filter(Boolean), thay = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#danhSach .nhom'), function (s) {
      var con = 0;
      Array.prototype.forEach.call(s.querySelectorAll('[data-tim]'), function (b) { var k = tu.every(function (t) { return b.dataset.tim.indexOf(t) >= 0; }); b.hidden = !k; if (k) con++; });
      s.hidden = !con; thay += con;
    });
    $('khongThay').hidden = !!thay;
  });

  // ---------- Mật khẩu 4 số của gói ----------
  var pinGoi = null;   // gói đang chờ nhập mật khẩu
  function hoiPin(g) {
    pinGoi = g; duong = []; veGoc();
    $('pinTenGoi').textContent = g.ten;
    $('oPin').value = ''; $('loiPin').textContent = ''; $('manPin').hidden = false;
    $('oPin').focus();
  }
  function dongPin() { pinGoi = null; $('manPin').hidden = true; }
  $('nutHuyPin').onclick = dongPin;
  $('manPin').addEventListener('keydown', function (e) { if (e.key === 'Escape') dongPin(); });
  $('oPin').addEventListener('input', function () {
    this.value = this.value.replace(/\D/g, '').slice(0, 4);
    if (this.value.length === 4) guiPin();
  });
  $('formPin').addEventListener('submit', function (e) { e.preventDefault(); guiPin(); });
  function guiPin() {
    var g = pinGoi, pin = $('oPin').value;
    if (!g || $('nutPin').disabled) return;
    if (pin.length !== 4) { $('loiPin').textContent = 'Hãy nhập đủ 4 số.'; return; }
    $('nutPin').disabled = $('oPin').disabled = true; $('nutPin').textContent = 'Đang kiểm tra…'; $('loiPin').textContent = '';
    goi({ viec: 'danhSach', token: phien.token, id: g.id, vaoGoi: true, pin: pin }).then(function (d) {
      if (pinGoi !== g) return;
      dongPin();
      duong = [{ id: g.id, ten: g.ten }]; veDuongDan(); veThuMuc(d);
    }).catch(function (err) {
      if (pinGoi !== g) return;
      if (/^(HET_PHIEN|MAY_KHAC|HET_QUYEN)$/.test(err.message)) { dongPin(); xuLyLoi(err); return; }
      $('loiPin').textContent = loiChu(err); $('oPin').value = '';
    }).then(function () {
      $('nutPin').disabled = $('oPin').disabled = false; $('nutPin').textContent = 'Mở gói';
      if (pinGoi) $('oPin').focus();
    });
  }

  var NHAN_LOAI = { pdf: 'PDF', word: 'Word', gdoc: 'Word', ppt: 'PowerPoint', gslide: 'PowerPoint', gsheet: 'Bảng tính', baigiang: 'Trình chiếu' };

  function moThuMuc(tm, laGoi) {
    duong.push({ id: tm.id, ten: tm.ten });
    veDuongDan(); dauTrang(tenTM(tm.ten), 'Đang mở…'); datTim(0);
    var ds = $('danhSach'); ds.innerHTML = '';
    var cho = el('div', 'khung-cho'); cho.appendChild(el('div', 'vong')); ds.appendChild(cho);
    window.scrollTo(0, 0);
    goi({ viec: 'danhSach', token: phien.token, id: tm.id, vaoGoi: !!laGoi }).then(veThuMuc)
      .catch(function (err) { ds.innerHTML = ''; $('phuThuMuc').textContent = ''; ds.appendChild(el('p', 'trong', 'Không mở được thư mục.')); xuLyLoi(err); });
  }

  function theTep(t, dep) {
    var b = el('button', 'dong'), c = el('span', 'chu'), chieu = t.loai === 'baigiang';
    b.appendChild(dep.so ? el('span', 'so' + (/^[A-Z]/.test(dep.so) ? ' ' + dep.so.toLowerCase() : ''), dep.so) : hinh(chieu ? 'chieu' : 'tep', 'nen ' + (chieu ? 'xanh' : 'lam')));
    c.appendChild(el('b', '', dep.t));
    var p = el('small', '', dep.p || (chieu ? 'Bài giảng trình chiếu' : 'Tài liệu xem trực tuyến')); c.appendChild(p);
    b.appendChild(c);
    if (dep.the) b.appendChild(el('span', 'nhan' + (/GV|Đáp/.test(dep.the) ? ' gv' : ''), dep.the));
    b.appendChild(el('span', 'loai ' + (chieu ? 'chieu' : ''), NHAN_LOAI[t.loai] || 'File'));
    b.title = t.ten; b.dataset.tim = boDau([dep.t, dep.p, dep.the, t.ten].join(' '));
    b.onclick = function () { moTaiLieu(t); };
    return b;
  }

  function veThuMuc(d) {
    var ds = $('danhSach'), ten = duong.length ? duong[duong.length - 1].ten : 'Kho tài liệu'; ds.innerHTML = '';
    var tm = d.thuMuc.slice().sort(function (x, y) { return thuTu(x.ten) - thuTu(y.ten) || soSanh(x.ten, y.ten); }), co = function (a, b) { return tm.filter(function (t) { var k = khoi(t.ten); return k >= a && k <= b; }); };
    var ve = function (l) { return l.map(function (t) { return theThuMuc(t); }); }, nhomKhoi = [['Tiểu học', co(1, 5)], ['Trung học cơ sở', co(6, 9)], ['Trung học phổ thông', co(10, 12)]], coKhoi = co(1, 12).length;
    nhomKhoi.forEach(function (n) { if (n[1].length) ds.appendChild(nhom(n[0], ve(n[1]), 'khoi')); });
    var khac = tm.filter(function (t) { return !khoi(t.ten); });
    if (khac.length) ds.appendChild(nhom(coKhoi ? 'Chương trình khác' : d.tep.length ? 'Thư mục' : '', ve(khac)));
    var goc = function (p) { return p.replace(/ · (Đề|Bài|Unit|Chuyên đề) \d+$/, ''); };
    var tep = d.tep.map(function (t) { var x = window.tenDep(t.ten); return { t: t, dep: x, bo: goc(x.p) }; }).sort(function (x, y) { return soSanh(x.bo, y.bo) || (+x.dep.so || 0) - (+y.dep.so || 0) || soSanh(x.dep.t, y.dep.t) || soSanh(x.dep.the, y.dep.the); });
    var bo = []; tep.forEach(function (x) { var c = bo[bo.length - 1]; if (c && c.ten === x.bo) c.ds.push(x); else bo.push({ ten: x.bo, ds: [x] }); });
    // nhiều bộ trong một thư mục (ví dụ đề ĐGNL và đề tốt nghiệp): tách nhóm có tiêu đề
    if (!(bo.length > 1 && bo.every(function (b) { return b.ten && b.ds.length > 1; }))) bo = tep.length ? [{ ten: tm.length ? 'Tài liệu' : '', ds: tep }] : [];
    bo.forEach(function (b) { ds.appendChild(nhom(b.ten, b.ds.map(function (x) { return theTep(x.t, x.dep); }), 'tep')); });
    if (!tm.length && !tep.length) ds.appendChild(el('p', 'trong', 'Thư mục này chưa có tài liệu.'));
    var k = khoi(ten), cha = duong.length > 1 && khoi(duong[duong.length - 2].ten);
    dauTrang(tenTM(ten), [tm.length && tm.length + ' thư mục', tep.length && tep.length + ' tài liệu'].filter(Boolean).join(' · '));
    if (cha) $('phuThuMuc').textContent = 'Khối ' + cha + ' · ' + $('phuThuMuc').textContent;
    datTim(tm.length + tep.length);
  }

  // ---------- Giải mã ----------
  function b64SangBytes(b64) {
    var s = atob(b64), n = s.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function xaoTron(u, chuoiKhoa) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(chuoiKhoa)).then(function (h) {
      var k = new Uint8Array(h), N = 8192, n = u.length, i;
      if (n <= 2 * N) { for (i = 0; i < n; i++) u[i] ^= k[i % 32]; return u; }
      for (i = 0; i < N; i++) u[i] ^= k[i % 32];
      for (i = n - N; i < n; i++) u[i] ^= k[i % 32];
      return u;
    });
  }

  // ---------- Lưu file đã mở trên máy (IndexedDB, đã xáo trộn bằng khoá riêng của máy) ----------
  var KHO_MAY = { ten: 'gwe-xem-tai-lieu', bang: 'pdf', toiDa: 20 };
  function moKho() {
    return new Promise(function (ok, loi) {
      if (!window.indexedDB) return loi(new Error('khong-idb'));
      var r = indexedDB.open(KHO_MAY.ten, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(KHO_MAY.bang, { keyPath: 'k' }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { loi(r.error); };
    });
  }
  function khoaMay() {
    var k = null;
    try { k = localStorage.getItem('gwe-xem-khoa-may'); } catch (e) {}
    if (!k) {
      var a = crypto.getRandomValues(new Uint8Array(32));
      k = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      try { localStorage.setItem('gwe-xem-khoa-may', k); } catch (e) {}
    }
    var u = new Uint8Array(32);
    for (var i = 0; i < 32; i++) u[i] = parseInt(k.substr(i * 2, 2), 16);
    return u;
  }
  function xoTronMay(u) {   // đảo ngược được: gọi 2 lần ra lại như cũ
    var k = khoaMay(), v = new Uint8Array(u.length);
    for (var i = 0; i < u.length; i++) v[i] = u[i] ^ k[i & 31] ^ (i * 131 & 255);
    return v;
  }
  function docKho(khoa, ngay) {
    return moKho().then(function (db) {
      return new Promise(function (ok) {
        var r = db.transaction(KHO_MAY.bang).objectStore(KHO_MAY.bang).get(khoa);
        r.onsuccess = function () {
          var x = r.result;
          ok(x && x.ngay === ngay ? xoTronMay(new Uint8Array(x.du)) : null);
        };
        r.onerror = function () { ok(null); };
      });
    }).catch(function () { return null; });
  }
  function ghiKho(khoa, ngay, bytes) {
    moKho().then(function (db) {
      var b = db.transaction(KHO_MAY.bang, 'readwrite').objectStore(KHO_MAY.bang);
      b.put({ k: khoa, ngay: ngay, luc: Date.now(), du: xoTronMay(bytes).buffer });
      var tat = b.getAll();
      tat.onsuccess = function () {
        var ds = tat.result.sort(function (a, c) { return c.luc - a.luc; });
        ds.slice(KHO_MAY.toiDa).forEach(function (x) { b.delete(x.k); });
      };
    }).catch(function () {});
  }
  function xoaKho() {
    try { indexedDB.deleteDatabase('gwe-bai-giang-am'); } catch (e) {}
    moKho().then(function (db) { db.transaction(KHO_MAY.bang, 'readwrite').objectStore(KHO_MAY.bang).clear(); }).catch(function () {});
  }

  // ---------- Trang xem ----------
  // Bài giảng trình chiếu (.baigiang.json): lấy nội dung sau khi đăng nhập, mở trang bai-giang/ ở TAB MỚI (cô dặn 2026-12-22).
  // Tab mới mở ngay lúc bấm (kẻo trình duyệt chặn cửa sổ bật lên); dữ liệu gửi qua localStorage một lần (?k=…), trang bài giảng đọc xong xoá ngay.
  // Bài có audio (slide Listening): phần audio quá lớn cho localStorage nên để trong IndexedDB, np.html đọc theo amK. Giữ 3 bài gần nhất, tối đa 12 giờ.
  function catAudio(data) {
    if (!data.audio) return Promise.resolve(data);
    var am = data.audio, k = 'am-' + Date.now();
    delete data.audio; data.amK = k;
    return new Promise(function (ok, loi) {
      var r = indexedDB.open('gwe-bai-giang-am', 1), hong = function () { loi(new Error('Máy này chưa lưu được audio của bài. Hãy thử lại bằng Chrome, không dùng cửa sổ ẩn danh.')); };
      r.onupgradeneeded = function () { r.result.createObjectStore('am', { keyPath: 'k' }); };
      r.onerror = hong;
      r.onsuccess = function () {
        var g = r.result.transaction('am', 'readwrite'), b = g.objectStore('am'), q = b.getAllKeys();
        q.onsuccess = function () {
          q.result.sort().reverse().forEach(function (x, i) { if (i >= 2 || Date.now() - x.slice(3) > 432e5) b.delete(x); });
          b.put({ k: k, audio: am });
        };
        g.oncomplete = function () { r.result.close(); ok(data); };
        g.onerror = g.onabort = function () { r.result.close(); hong(); };
      };
    });
  }
  function moBaiGiang(t) {
    var w = null; try { w = window.open('about:blank', '_blank'); } catch (e) {}
    if (w) { try { w.document.write('<p style="font:18px Arial;padding:24px">Đang mở bài giảng…</p>'); } catch (e) {} }
    thongBao('Đang mở bài giảng…');
    goi({ viec: 'moFile', token: phien.token, id: t.id }).then(function (d) { return catAudio(JSON.parse(d.noiDung)); }).then(function (data) {
      var goi1 = JSON.stringify({ data: data, nguoi: { ten: phien.ten, email: phien.email } });
      if (w && !w.closed) {
        var k = 'gwe-bg-' + Date.now();
        try { Object.keys(localStorage).forEach(function (x) { if (x.indexOf('gwe-bg-') === 0) localStorage.removeItem(x); }); localStorage.setItem(k, goi1); }
        catch (e) { w.close(); w = null; }
        if (w) { w.location.href = 'bai-giang/index.html?k=' + k; thongBao('Đã mở bài giảng ở tab mới.'); return; }
      }
      sessionStorage.setItem('gwe-bai-giang', goi1);
      location.href = 'bai-giang/index.html';
    }).catch(function (e) { if (w && !w.closed) w.close(); xuLyLoi(e); });
  }

  function moTaiLieu(t) {
    if (t.loai === 'baigiang') return moBaiGiang(t);
    hienMan('manXem');
    $('tenTaiLieu').textContent = t.ten;
    $('vungTrang').innerHTML = '';
    $('tongTrang').textContent = '0'; $('oTrang').value = '1';
    $('dangTai').hidden = false; $('chuDangTai').textContent = 'Đang mở tài liệu…';
    if (!t.theoMa) history.pushState({ xem: 1 }, '');
    var maXem = Date.now();
    xem = { ma: maXem, pdf: null, trang: [], zoom: 1, obs: null, theoMa: t.theoMa || '' };
    var batDau = Date.now();
    var henChu = setInterval(function () {
      var s = Math.round((Date.now() - batDau) / 1000);
      if (s >= 4 && /^Đang (mở|chuẩn bị)/.test($('chuDangTai').textContent)) {
        $('chuDangTai').textContent = s < 12 ? 'Đang chuẩn bị tài liệu… ' + s + ' giây'
          : 'File Word mở lần đầu cần chuyển đổi, cô/em chờ thêm chút… ' + s + ' giây';
      }
    }, 1000);
    var khoaKho = t.theoMa ? '' : phien.email + '|' + t.id;
    function taiTuMayChu() {
      var yc = t.theoMa ? { viec: 'moTheoMa', ma: t.theoMa } : { viec: 'moFile', token: phien.token, id: t.id };
      return taiFile(yc, function (da) {
        if (xem && xem.ma === maXem) $('chuDangTai').textContent = 'Đang tải tài liệu… ' + (da / 1048576).toFixed(1) + ' MB';
      }).then(function (d) {
        if (!xem || xem.ma !== maXem) return null;
        $('chuDangTai').textContent = 'Đang hiển thị…';
        if (t.theoMa) { $('tenTaiLieu').textContent = d.ten || t.ten; return xaoTron(b64SangBytes(d.duLieu), 'ma|' + t.theoMa + '|' + d.id); }
        return xaoTron(b64SangBytes(d.duLieu), phien.token + '|' + t.id);
      }).then(function (bytes) {
        if (bytes && t.ngay && khoaKho) ghiKho(khoaKho, t.ngay, bytes);
        return bytes;
      });
    }
    var coSan = boNhoFile[t.id]
      ? Promise.resolve(boNhoFile[t.id])
      : (t.ngay && khoaKho ? docKho(khoaKho, t.ngay) : Promise.resolve(null)).then(function (daLuu) {
          if (!daLuu) return taiTuMayChu();
          // Mở từ bản đã lưu trên máy: vẫn báo máy chủ để kiểm quyền + ghi nhật ký (không phải chờ)
          goi({ viec: 'ghiXem', token: phien.token, id: t.id }).catch(function (err) {
            if (/^(HET_PHIEN|MAY_KHAC|HET_QUYEN|CAN_PIN)$/.test(err.message) || /không được xem/.test(err.message)) xuLyLoi(err);
          });
          return daLuu;
        }).then(function (bytes) {
          if (!bytes) return null;
          boNhoFile[t.id] = bytes; thuTuNho.push(t.id);
          while (thuTuNho.length > 3) delete boNhoFile[thuTuNho.shift()];
          return bytes;
        });
    coSan.then(function (bytes) {
      clearInterval(henChu);
      if (!bytes || !xem || xem.ma !== maXem) return null;
      return pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    }).then(function (pdf) {
      if (!pdf || !xem || xem.ma !== maXem) return null;
      xem.pdf = pdf;
      $('tongTrang').textContent = pdf.numPages;
      var cacTrang = [];
      for (var i = 1; i <= pdf.numPages; i++) cacTrang.push(pdf.getPage(i));
      return Promise.all(cacTrang);
    }).then(function (pages) {
      if (!pages || !xem || xem.ma !== maXem) return;
      xem.trang = pages.map(function (p) { return { page: p, vp: p.getViewport({ scale: 1 }), div: null, task: null, daVe: false }; });
      dungTrang();
      $('dangTai').hidden = true;
    }).catch(function (err) {
      clearInterval(henChu);
      $('dangTai').hidden = true;
      dongXem();
      if (t.theoMa) {
        var loiMa = /^(HET_PHIEN|MAY_KHAC|HET_QUYEN)$/.test(String(err && err.message)) ? 'Máy chủ đang cập nhật, em thử lại sau ít phút nhé.' : loiChu(err);
        if (phien) { vaoThuVien(); thongBao(loiMa); }
        else { hienMan('manDangNhap'); $('loiDangNhap').textContent = loiMa; }
        return;
      }
      hienMan('manThuVien');
      xuLyLoi(err);
    });
  }

  function beRongTrang() {
    var vung = $('vungTrang');
    var co = Math.min(vung.clientWidth - 24, 880);
    return Math.max(240, Math.round(co * xem.zoom));
  }

  function dungTrang() {
    var vung = $('vungTrang');
    vung.innerHTML = '';
    if (xem.obs) xem.obs.disconnect();
    var w = beRongTrang();
    xem.obs = new IntersectionObserver(function (ds) {
      ds.forEach(function (d) {
        var tr = xem.trang[+d.target.dataset.i];
        if (d.isIntersecting) veTrang(tr); else boTrang(tr);
      });
    }, { root: vung, rootMargin: '1200px 0px' });
    xem.trang.forEach(function (tr, i) {
      var div = el('div', 'trang');
      div.dataset.i = i;
      div.style.width = w + 'px';
      div.style.height = Math.round(w * tr.vp.height / tr.vp.width) + 'px';
      div.appendChild(el('span', 'so', 'Trang ' + (i + 1)));
      div.appendChild(el('div', 'lop-che'));
      tr.div = div; tr.daVe = false; tr.task = null;
      vung.appendChild(div);
      xem.obs.observe(div);
    });
    $('mucZoom').textContent = Math.round(xem.zoom * 100) + '%';
  }

  function veTrang(tr) {
    if (tr.daVe) return;
    tr.daVe = true;
    var w = parseFloat(tr.div.style.width);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var scale = w * dpr / tr.vp.width;
    var vp = tr.page.getViewport({ scale: scale });
    var cv = document.createElement('canvas');
    cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    var ctx = cv.getContext('2d');
    tr.task = tr.page.render({ canvasContext: ctx, viewport: vp });
    tr.task.promise.then(function () {
      if (!tr.daVe) return;
      veDauChim(ctx, cv.width, cv.height, dpr);
      var cu = tr.div.querySelector('canvas'); if (cu) cu.remove();
      tr.div.insertBefore(cv, tr.div.firstChild);
    }).catch(function () {});
  }

  function boTrang(tr) {
    if (!tr.daVe) return;
    tr.daVe = false;
    if (tr.task) { try { tr.task.cancel(); } catch (e) {} tr.task = null; }
    var cv = tr.div.querySelector('canvas');
    if (cv) { cv.width = 0; cv.height = 0; cv.remove(); }
  }

  // Dấu chìm: tên người xem + msminhthu.com in chéo, mờ
  function veDauChim(ctx, W, H, dpr) {
    var chu = xem && xem.theoMa ? 'Mã ' + xem.theoMa + ' · Tiếng Anh Ms. Minh Thư · msminhthu.com'
      : (phien.ten ? phien.ten + ' · ' : '') + phien.email + ' · msminhthu.com';
    ctx.save();
    ctx.globalAlpha = 0.11;
    ctx.fillStyle = '#e06a10';
    var co = Math.round(Math.max(16, W / 26));
    ctx.font = '600 ' + co + 'px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    var buocX = ctx.measureText(chu).width + co * 3, buocY = co * 6;
    var R = Math.sqrt(W * W + H * H) / 2 + buocX;
    for (var y = -R, hang = 0; y < R; y += buocY, hang++) {
      for (var x = -R + (hang % 2 ? buocX / 2 : 0); x < R; x += buocX) ctx.fillText(chu, x, y);
    }
    ctx.restore();
  }

  function trangHienTai() {
    var vung = $('vungTrang'), moc = vung.scrollTop + vung.clientHeight / 3, so = 1;
    for (var i = 0; i < xem.trang.length; i++) {
      if (xem.trang[i].div.offsetTop <= moc) so = i + 1; else break;
    }
    return so;
  }
  function denTrang(so) {
    if (!xem || !xem.trang.length) return;
    so = Math.max(1, Math.min(xem.trang.length, so | 0));
    $('vungTrang').scrollTop = xem.trang[so - 1].div.offsetTop - 12;
    $('oTrang').value = so;
  }
  function doiZoom(buoc) {
    if (!xem || !xem.trang.length) return;
    var so = trangHienTai();
    xem.zoom = Math.max(0.5, Math.min(2.5, Math.round((xem.zoom + buoc) * 100) / 100));
    xem.trang.forEach(boTrang);
    dungTrang();
    denTrang(so);
  }

  $('vungTrang').addEventListener('scroll', function () {
    if (xem && xem.trang.length && document.activeElement !== $('oTrang')) $('oTrang').value = trangHienTai();
  }, { passive: true });
  $('nutTruoc').onclick = function () { denTrang(trangHienTai() - 1); };
  $('nutSau').onclick = function () { denTrang(trangHienTai() + 1); };
  $('nutNho').onclick = function () { doiZoom(-0.25); };
  $('nutTo').onclick = function () { doiZoom(0.25); };
  $('oTrang').addEventListener('keydown', function (e) { if (e.key === 'Enter') { denTrang(+this.value); this.blur(); } });
  $('oTrang').addEventListener('focus', function () { this.select(); });

  function dongXem() {
    if (!xem) return;
    if (xem.obs) xem.obs.disconnect();
    xem.trang.forEach(boTrang);
    if (xem.pdf) xem.pdf.destroy();
    xem = null;
    $('vungTrang').innerHTML = '';
  }
  $('nutQuayLai').onclick = function () {
    if (xem && xem.theoMa) { dongXem(); if (phien) vaoThuVien(); else location.href = NHA_SACH; return; }
    history.back();
  };
  window.addEventListener('popstate', function () {
    if (xem && !xem.theoMa) { dongXem(); hienMan('manThuVien'); }
  });
  var henResize;
  window.addEventListener('resize', function () {
    clearTimeout(henResize);
    henResize = setTimeout(function () { if (xem && xem.trang.length) { var so = trangHienTai(); xem.trang.forEach(boTrang); dungTrang(); denTrang(so); } }, 250);
  });

  // ---------- Chặn tải về / in / chuột phải ----------
  document.addEventListener('contextmenu', function (e) { if (!/INPUT/.test(e.target.tagName)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'p')) { e.preventDefault(); thongBao('Tài liệu chỉ xem trực tuyến, không tải về hoặc in.'); return; }
    if (!xem || document.activeElement === $('oTrang')) return;
    if (k === 'arrowright' || k === 'pagedown') { if (k === 'arrowright') { e.preventDefault(); denTrang(trangHienTai() + 1); } }
    if (k === 'arrowleft') { e.preventDefault(); denTrang(trangHienTai() - 1); }
  });

  // ---------- Máy chủ thử (khi chưa dán API_URL) ----------
  var cayThu = null;
  function mayChuThu(yc) {
    if (!cayThu) return fetch('demo/cay.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) { cayThu = c; return mayChuThu(yc); });
    var GOI = [{ id: 'g1', ten: 'BỘ TEST KIỂM TRA GK1 – GLOBAL 11' }, { id: 'g2', ten: 'ĐỀ THI THỬ THPT 2027' }];
    var TM = {
      g1: { ten: GOI[0].ten, thuMuc: [{ id: 't9', ten: 'TEST 9 – G11 – GK1 – CB' }], tep: [{ id: 'bg1', ten: 'G11_TV_U6_Bai giang tu vung', loai: 'baigiang', ngay: 1 }, { id: 'f1', ten: '[HS] ĐỀ 01 LỚP 11 KIỂM TRA GIỮA KÌ I', loai: 'pdf', ngay: 1 }] },
      t9: { ten: 'TEST 9 – G11 – GK1 – CB', thuMuc: [], tep: [{ id: 'f2', ten: '[GV] ĐỀ 09 LỚP 11 KIỂM TRA GIỮA KÌ I', loai: 'pdf', ngay: 1 }, { id: 'f3', ten: '[HS] ĐỀ 09 LỚP 11 KIỂM TRA GIỮA KÌ I', loai: 'word', ngay: 1 }] },
      g2: { ten: GOI[1].ten, thuMuc: [], tep: [] }
    };
    if (cayThu.GOI) { GOI = cayThu.GOI; TM = cayThu.TM; }
    var cho = function (v, ms) { return new Promise(function (r) { setTimeout(function () { r(v); }, ms || 400); }); };
    if (yc.viec === 'dangNhap') {
      if (!/@gmail\.com$/.test(yc.email) || yc.matKhau !== '123456') return cho(null).then(function () { throw new Error('Email hoặc mật khẩu không đúng. Còn 4 lần thử. (Chế độ thử: email @gmail.com, mật khẩu 123456)'); });
      return cho({ ok: true, token: 'tok-thu', ten: 'Trợ giảng thử', email: yc.email, goi: GOI, hetHan: Date.now() + 7 * 86400e3 });
    }
    if (yc.viec === 'danhSach' && yc.id === 'g1' && yc.vaoGoi && yc.pin !== '0427') return cho(null).then(function () { throw new Error(yc.pin ? 'Mật khẩu không đúng. Còn 4 lần thử. (Chế độ thử: 0427)' : 'CAN_PIN'); });
    if (yc.viec === 'danhSach') return cho(Object.assign({ ok: true }, TM[yc.id]));
    if (yc.viec === 'dangXuat') return cho({ ok: true });
    if (yc.viec === 'kiemPhien') return cho({ ok: true, goi: cayThu.GOI ? GOI : GOI.concat({ id: 'g3', ten: 'GÓI MỚI THÊM (thử)' }) });
    if (yc.viec === 'ghiXem') return cho({ ok: true });
    if (yc.viec === 'moTheoMa') {
      if (!/^HK12D[12]$/.test(yc.ma)) return cho(null).then(function () { throw new Error('Không tìm thấy tài liệu mã ' + yc.ma + '. (Chế độ thử: mã HK12D1 hoặc HK12D2)'); });
      return fetch('demo/mau.pdf').then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
        return xaoTron(new Uint8Array(buf), 'ma|' + yc.ma + '|demo');
      }).then(function (u) {
        var s = '', B = 0x8000;
        for (var i = 0; i < u.length; i += B) s += String.fromCharCode.apply(null, u.subarray(i, i + B));
        return { ok: true, id: 'demo', ten: 'ĐỀ ÔN TẬP CUỐI HKI LỚP 12 (thử)', duLieu: btoa(s) };
      });
    }
    if (yc.viec === 'moFile' && yc.id === 'bg1') {
      return fetch('demo/bai-giang-thu.baigiang.json').then(function (r) { return r.text(); }).then(function (x) { return { ok: true, loai: 'baigiang', ten: 'thử', noiDung: x }; });
    }
    if (yc.viec === 'moFile') {
      return fetch('demo/mau.pdf').then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
        return xaoTron(new Uint8Array(buf), yc.token + '|' + yc.id);
      }).then(function (u) {
        var s = '', B = 0x8000;
        for (var i = 0; i < u.length; i += B) s += String.fromCharCode.apply(null, u.subarray(i, i + B));
        return { ok: true, ten: 'demo', duLieu: btoa(s) };
      });
    }
    return Promise.reject(new Error('?'));
  }

  // ---------- Khởi động ----------
  phien = docPhien();
  if (maCanTim) moTheoMa(maCanTim);
  else if (phien) { vaoThuVien(); lamMoiGoi(); } else hienMan('manDangNhap');
  if (CHE_DO_THU && !maCanTim) $('loiDangNhap').textContent = 'Chế độ thử (chưa nối máy chủ) – email @gmail.com bất kỳ, mật khẩu 123456';
})();
