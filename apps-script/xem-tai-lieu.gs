/**
 * KHO TÀI LIỆU XEM ONLINE – Grow with English · Ms. Minh Thư
 * Máy chủ Apps Script: đọc tài liệu trong Google Drive của cô, chỉ cho EMAIL được cấp đăng nhập
 * (mã 6 số gửi về đúng hộp thư đó), gửi nội dung (đã xáo trộn) cho trang xem.
 * Link Drive KHÔNG bao giờ lộ ra ngoài, file trên Drive vẫn để chế độ RIÊNG TƯ.
 *
 * Cài đặt: xem HUONG-DAN.md (chạy hàm caiDatLanDau, rồi Triển khai → Ứng dụng web).
 * Sửa code xong: chạy lại caiDatLanDau (để cấp quyền mới nếu có), rồi
 * Deploy → Manage deployments → ✏️ → Version: New version → Deploy.
 */

// ===== CÀI ĐẶT =====
var CAU_HINH = {
  NGAY_PHIEN: 7,         // đăng nhập 1 lần dùng được bao nhiêu ngày trên máy đó
  MOT_MAY: true,         // true = mỗi email chỉ xem trên 1 máy cùng lúc (đăng nhập máy mới thì máy cũ bị thoát)
  PHUT_MA: 10,           // mã 6 số gửi qua email có hiệu lực bao nhiêu phút
  MB_TOI_DA: 40          // file PDF lớn hơn số này (MB) sẽ báo lỗi
};

var TEN_THU_MUC_GOC = 'KHO TÀI LIỆU XEM ONLINE';
var TEN_BANG_TINH = 'QUYỀN XEM TÀI LIỆU';
var TEN_THU_MUC_PDF = '_ban_pdf_tu_dong';   // thư mục ẩn chứa bản PDF chuyển từ Word/PowerPoint
var TIEU_DE_COT = ['Email được cấp', 'Họ tên', 'Gói được xem (tên thư mục, cách bằng dấu phẩy; * = tất cả)', 'Hạn dùng (để trống = không hạn)', 'Ghi chú'];
var MIME_PDF = 'application/pdf';
var MIME_HO_TRO = {
  'application/pdf': 'pdf',
  'application/vnd.google-apps.document': 'gdoc',
  'application/vnd.google-apps.presentation': 'gslide',
  'application/vnd.google-apps.spreadsheet': 'gsheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word',
  'application/msword': 'word',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'ppt',
  'application/vnd.ms-powerpoint': 'ppt'
};

// ===== CHẠY: lần đầu tạo thư mục + bảng tính; các lần sau chỉ cập nhật và cấp quyền mới =====
function caiDatLanDau() {
  var p = PropertiesService.getScriptProperties();
  var thuMuc, bang;
  if (p.getProperty('THU_MUC_GOC')) thuMuc = DriveApp.getFolderById(p.getProperty('THU_MUC_GOC'));
  else {
    thuMuc = DriveApp.createFolder(TEN_THU_MUC_GOC);
    thuMuc.createFolder('GÓI MẪU – xoá hoặc đổi tên');
    p.setProperty('THU_MUC_GOC', thuMuc.getId());
  }
  if (p.getProperty('BANG_TINH')) bang = SpreadsheetApp.openById(p.getProperty('BANG_TINH'));
  else {
    bang = SpreadsheetApp.create(TEN_BANG_TINH);
    var q = bang.getSheets()[0];
    q.setName('QuyenXem');
    q.getRange(1, 1, 1, 5).setValues([TIEU_DE_COT]);
    q.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#fde7d3');
    q.setFrozenRows(1);
    q.setColumnWidths(1, 5, 220);
    q.getRange('D:D').setNumberFormat('dd/mm/yyyy');
    var nk = bang.insertSheet('NhatKy');
    nk.getRange(1, 1, 1, 5).setValues([['Thời gian', 'Email', 'Họ tên', 'Việc', 'Tài liệu']]).setFontWeight('bold');
    nk.setFrozenRows(1);
    p.setProperty('BANG_TINH', bang.getId());
  }
  // Đổi tiêu đề cột A sang "Email được cấp" (bảng tạo từ bản cũ dùng mã truy cập)
  var qx = bang.getSheetByName('QuyenXem');
  if (String(qx.getRange('A1').getValue()) !== TIEU_DE_COT[0]) qx.getRange('A1').setValue(TIEU_DE_COT[0]);
  var nk2 = bang.getSheetByName('NhatKy');
  if (nk2 && String(nk2.getRange('B1').getValue()) !== 'Email') nk2.getRange('B1').setValue('Email');
  MailApp.getRemainingDailyQuota();   // để Google xin quyền gửi email
  Logger.log('Thư mục gốc (bỏ tài liệu vào đây): ' + thuMuc.getUrl());
  Logger.log('Bảng tính quyền xem: ' + bang.getUrl());
  Logger.log('Hôm nay còn gửi được ' + MailApp.getRemainingDailyQuota() + ' email mã đăng nhập.');
}

// ===== NHẬN YÊU CẦU TỪ TRANG XEM =====
function doGet() {
  return traVe({ ok: true, ten: 'Kho tài liệu xem online – máy chủ đang chạy' });
}

function doPost(e) {
  try {
    var yc = JSON.parse(e.postData.contents || '{}');
    if (yc.viec === 'guiMa') return traVe(guiMa(yc.email));
    if (yc.viec === 'dangNhap') return traVe(dangNhap(yc.email, yc.maSo));
    if (yc.viec === 'dangXuat') { xoaPhien(yc.token); return traVe({ ok: true }); }
    var phien = layPhien(yc.token);
    if (yc.viec === 'danhSach') return traVe(danhSach(phien, yc.id));
    if (yc.viec === 'moFile') return traVe(moFile(phien, yc.id, yc.token));
    throw new Error('Yêu cầu không hợp lệ.');
  } catch (err) {
    return traVe({ ok: false, loi: String(err && err.message || err) });
  }
}

function traVe(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ===== QUYỀN XEM THEO EMAIL =====
function chuanHoa(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
function chuanEmail(s) { return String(s || '').toLowerCase().replace(/\s/g, ''); }

// Tìm email trong bảng QuyenXem → {email, ten, goi:[{id,ten}]}; báo lỗi nếu không có / hết hạn / chưa có gói
function timQuyen(email) {
  var p = PropertiesService.getScriptProperties();
  var dong = SpreadsheetApp.openById(p.getProperty('BANG_TINH')).getSheetByName('QuyenXem').getDataRange().getValues();
  var hang = null;
  for (var i = 1; i < dong.length; i++) {
    if (chuanEmail(dong[i][0]) === email) { hang = dong[i]; break; }
  }
  if (!hang) throw new Error('Email này chưa được Ms. Minh Thư cấp quyền xem.');
  var han = hang[3];
  if (han instanceof Date) {
    var cuoiNgay = new Date(han.getFullYear(), han.getMonth(), han.getDate(), 23, 59, 59);
    if (cuoiNgay < new Date()) throw new Error('Quyền xem của email này đã hết hạn. Liên hệ Ms. Minh Thư để gia hạn.');
  }
  var goc = DriveApp.getFolderById(p.getProperty('THU_MUC_GOC'));
  var muon = String(hang[2] || '').split(',').map(chuanHoa).filter(String);
  var tatCa = muon.indexOf('*') >= 0 || muon.indexOf('tat ca') >= 0;
  var goi = [];
  var it = goc.getFolders();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().charAt(0) === '_') continue;
    if (tatCa || muon.indexOf(chuanHoa(f.getName())) >= 0) goi.push({ id: f.getId(), ten: f.getName() });
  }
  goi.sort(soSanhTen);
  if (!goi.length) throw new Error('Email này chưa được mở gói tài liệu nào.');
  return { email: email, ten: String(hang[1] || ''), goi: goi };
}

// Bước 1: gửi mã 6 số về email
function guiMa(emailNhap) {
  var email = chuanEmail(emailNhap);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Hãy nhập đúng địa chỉ email.');
  var cache = CacheService.getScriptCache();
  if (cache.get('vuaGui:' + email)) throw new Error('Mã vừa được gửi. Kiểm tra hộp thư (cả mục Spam/Quảng cáo), 1 phút sau mới gửi lại được.');
  var quyen = timQuyen(email);
  var maSo = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('otp:' + email, JSON.stringify({ ma: maSo, lan: 0 }), CAU_HINH.PHUT_MA * 60);
  cache.put('vuaGui:' + email, '1', 60);
  MailApp.sendEmail({
    to: email,
    subject: 'Mã đăng nhập Kho tài liệu – Ms. Minh Thư: ' + maSo,
    name: 'Kho tài liệu Ms. Minh Thư',
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2b2b2b">' +
      '<p>Chào ' + (quyen.ten || 'bạn') + ',</p>' +
      '<p>Mã đăng nhập Kho tài liệu của bạn là:</p>' +
      '<p style="font-size:30px;font-weight:bold;letter-spacing:6px;color:#d4630b">' + maSo + '</p>' +
      '<p>Mã có hiệu lực trong ' + CAU_HINH.PHUT_MA + ' phút. Không chia sẻ mã này cho người khác.</p>' +
      '<p style="color:#6b6b6b;font-size:13px">Nếu bạn không yêu cầu đăng nhập, hãy bỏ qua email này.</p>' +
      '<p style="color:#3a9d3f">Grow with English · Tiếng Anh Ms. Minh Thư</p></div>'
  });
  ghiNhatKy({ ma: email, ten: quyen.ten }, 'Gửi mã đăng nhập', '');
  return { ok: true };
}

// Bước 2: kiểm tra mã 6 số → tạo phiên
function dangNhap(emailNhap, maSoNhap) {
  var email = chuanEmail(emailNhap);
  var cache = CacheService.getScriptCache();
  var s = cache.get('otp:' + email);
  if (!s) throw new Error('Mã đã hết hạn hoặc chưa được gửi. Bấm "Gửi lại mã".');
  var otp = JSON.parse(s);
  if (String(maSoNhap || '').replace(/\D/g, '') !== otp.ma) {
    otp.lan++;
    if (otp.lan >= 5) { cache.remove('otp:' + email); throw new Error('Nhập sai quá 5 lần. Bấm "Gửi lại mã" để lấy mã mới.'); }
    cache.put('otp:' + email, JSON.stringify(otp), CAU_HINH.PHUT_MA * 60);
    throw new Error('Mã không đúng, còn ' + (5 - otp.lan) + ' lần thử.');
  }
  cache.remove('otp:' + email);
  var quyen = timQuyen(email);

  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var het = Date.now() + CAU_HINH.NGAY_PHIEN * 86400000;
  var phien = { ma: email, ten: quyen.ten, goi: quyen.goi.map(function (g) { return g.id; }), het: het };
  var props = PropertiesService.getScriptProperties();
  donPhienCu(props);
  if (CAU_HINH.MOT_MAY) {
    var cu = props.getProperty('m:' + email);
    if (cu) { cache.put('bi:' + cu, '1', 21600); xoaPhien(cu); }
    props.setProperty('m:' + email, token);
  }
  props.setProperty('t:' + token, JSON.stringify(phien));
  cache.put('kt:' + token, '1', 600);
  ghiNhatKy(phien, 'Đăng nhập', '');
  return { ok: true, token: token, ten: quyen.ten, email: email, goi: quyen.goi, hetHan: het };
}

function xoaPhien(token) {
  if (!token) return;
  PropertiesService.getScriptProperties().deleteProperty('t:' + token);
  CacheService.getScriptCache().remove('kt:' + token);
}

function donPhienCu(props) {
  var tat = props.getProperties(), bay = Date.now();
  Object.keys(tat).forEach(function (k) {
    if (k.indexOf('t:') !== 0) return;
    try { if (JSON.parse(tat[k]).het < bay) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}

// Mỗi yêu cầu: kiểm tra phiên; cứ 10 phút đọc lại bảng tính để cô xoá/sửa quyền là có hiệu lực ngay
function layPhien(token) {
  if (!token) throw new Error('HET_PHIEN');
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('t:' + token);
  if (!s) {
    // Máy này bị thoát do email đăng nhập ở máy khác?
    throw new Error(CacheService.getScriptCache().get('bi:' + token) ? 'MAY_KHAC' : 'HET_PHIEN');
  }
  var phien = JSON.parse(s);
  if (phien.het < Date.now()) { xoaPhien(token); throw new Error('HET_PHIEN'); }
  if (CAU_HINH.MOT_MAY && props.getProperty('m:' + phien.ma) !== token) {
    xoaPhien(token); throw new Error('MAY_KHAC');
  }
  var cache = CacheService.getScriptCache();
  if (!cache.get('kt:' + token)) {
    var quyen;
    try { quyen = timQuyen(phien.ma); } catch (e) { xoaPhien(token); throw new Error('HET_QUYEN'); }
    phien.ten = quyen.ten;
    phien.goi = quyen.goi.map(function (g) { return g.id; });
    props.setProperty('t:' + token, JSON.stringify(phien));
    cache.put('kt:' + token, '1', 600);
  }
  return phien;
}

// ===== KIỂM TRA TÀI LIỆU CÓ NẰM TRONG GÓI ĐƯỢC XEM =====
function thuocGoi(muc, phien) {
  var cache = CacheService.getScriptCache();
  var daBiet = cache.get('goiCua:' + muc.getId());
  if (daBiet) return phien.goi.indexOf(daBiet) >= 0;
  var hangDoi = [muc], daXem = {}, buoc = 0;
  while (hangDoi.length && buoc < 60) {
    var x = hangDoi.shift(); buoc++;
    var id = x.getId();
    if (daXem[id]) continue;
    daXem[id] = 1;
    if (phien.goi.indexOf(id) >= 0) { cache.put('goiCua:' + muc.getId(), id, 3600); return true; }
    var cha = x.getParents();
    while (cha.hasNext()) hangDoi.push(cha.next());
  }
  return false;
}

function soSanhTen(a, b) {
  return String(a.ten).localeCompare(String(b.ten), 'vi', { numeric: true, sensitivity: 'base' });
}

// ===== DANH SÁCH THƯ MỤC / FILE =====
function danhSach(phien, id) {
  var tm = DriveApp.getFolderById(id);
  if (!thuocGoi(tm, phien)) throw new Error('Email của bạn không được xem thư mục này.');
  var thuMuc = [], tep = [];
  var a = tm.getFolders();
  while (a.hasNext()) {
    var f = a.next();
    if (f.getName().charAt(0) === '_') continue;
    thuMuc.push({ id: f.getId(), ten: f.getName() });
  }
  var b = tm.getFiles();
  while (b.hasNext()) {
    var t = b.next();
    var loai = MIME_HO_TRO[t.getMimeType()];
    if (!loai || t.getName().charAt(0) === '_') continue;
    tep.push({ id: t.getId(), ten: t.getName().replace(/\.(pdf|docx?|pptx?)$/i, ''), loai: loai, ngay: t.getLastUpdated().getTime() });
  }
  thuMuc.sort(soSanhTen); tep.sort(soSanhTen);
  return { ok: true, ten: tm.getName(), thuMuc: thuMuc, tep: tep };
}

// ===== MỞ FILE: chuyển sang PDF, xáo trộn đầu/cuối rồi gửi đi =====
function moFile(phien, id, token) {
  var tep = DriveApp.getFileById(id);
  if (!MIME_HO_TRO[tep.getMimeType()]) throw new Error('Loại file này chưa xem được.');
  if (!thuocGoi(tep, phien)) throw new Error('Email của bạn không được xem tài liệu này.');
  var blob = layPdf(tep);
  var bytes = blob.getBytes();
  if (bytes.length > CAU_HINH.MB_TOI_DA * 1048576) throw new Error('File quá lớn để xem online. Hãy tách nhỏ file.');
  xaoTron(bytes, token + '|' + id);
  ghiNhatKy(phien, 'Xem', tep.getName());
  return { ok: true, ten: tep.getName().replace(/\.(pdf|docx?|pptx?)$/i, ''), duLieu: Utilities.base64Encode(bytes) };
}

// Xáo 8 KB đầu và 8 KB cuối bằng khoá SHA-256(token|id) – trang xem tự giải mã.
function xaoTron(bytes, chuoiKhoa) {
  var khoa = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, chuoiKhoa, Utilities.Charset.UTF_8);
  var N = 8192, n = bytes.length;
  function xo(i) {
    var v = (bytes[i] ^ khoa[i % 32]) & 255;
    bytes[i] = v > 127 ? v - 256 : v;
  }
  if (n <= 2 * N) { for (var i = 0; i < n; i++) xo(i); return; }
  for (var j = 0; j < N; j++) xo(j);
  for (var k = n - N; k < n; k++) xo(k);
}

function layPdf(tep) {
  var mime = tep.getMimeType();
  if (mime === MIME_PDF) return tep.getBlob();
  if (mime.indexOf('application/vnd.google-apps.') === 0) return tep.getAs(MIME_PDF);
  // Word / PowerPoint: chuyển 1 lần, lưu bản PDF vào thư mục ẩn, lần sau dùng lại
  var tenPdf = tep.getId() + '_' + tep.getLastUpdated().getTime() + '.pdf';
  var cache = CacheService.getScriptCache();
  var idPdf = cache.get('pdf:' + tenPdf);
  if (idPdf) { try { return DriveApp.getFileById(idPdf).getBlob(); } catch (e) { /* bị xoá → làm lại */ } }
  var p = PropertiesService.getScriptProperties();
  var goc = DriveApp.getFolderById(p.getProperty('THU_MUC_GOC'));
  var itTm = goc.getFoldersByName(TEN_THU_MUC_PDF);
  var tmPdf = itTm.hasNext() ? itTm.next() : goc.createFolder(TEN_THU_MUC_PDF);
  var co = tmPdf.getFilesByName(tenPdf);
  if (co.hasNext()) {
    var f = co.next();
    cache.put('pdf:' + tenPdf, f.getId(), 21600);
    return f.getBlob();
  }
  var dich = mime.indexOf('presentation') >= 0 || mime === 'application/vnd.ms-powerpoint'
    ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.document';
  var tam = Drive.Files.copy({ name: '_tam_' + tep.getName(), mimeType: dich, parents: [tmPdf.getId()] }, tep.getId());
  var pdf = DriveApp.getFileById(tam.id).getAs(MIME_PDF).setName(tenPdf);
  DriveApp.getFileById(tam.id).setTrashed(true);
  // xoá bản PDF cũ của cùng file (khi cô sửa file gốc)
  var cu = tmPdf.searchFiles('title contains "' + tep.getId() + '_"');
  while (cu.hasNext()) cu.next().setTrashed(true);
  var moi = tmPdf.createFile(pdf);
  cache.put('pdf:' + tenPdf, moi.getId(), 21600);
  return pdf;
}

function ghiNhatKy(phien, viec, taiLieu) {
  try {
    var bang = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('BANG_TINH'));
    bang.getSheetByName('NhatKy').appendRow([new Date(), phien.ma, phien.ten, viec, taiLieu]);
  } catch (e) { /* không chặn việc xem nếu ghi nhật ký lỗi */ }
}
