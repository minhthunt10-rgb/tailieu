/**
 * KHO TÀI LIỆU XEM ONLINE – Grow with English · Ms. Minh Thư
 * Máy chủ Apps Script: đọc tài liệu trong Google Drive của cô, kiểm tra mã truy cập,
 * gửi nội dung (đã xáo trộn) cho trang xem. Link Drive KHÔNG bao giờ lộ ra ngoài,
 * file trên Drive vẫn để chế độ RIÊNG TƯ.
 *
 * Cài đặt: xem HUONG-DAN.md (chạy hàm caiDatLanDau một lần, rồi Triển khai → Ứng dụng web).
 */

// ===== CÀI ĐẶT =====
var CAU_HINH = {
  GIO_PHIEN: 6,          // đăng nhập giữ được bao nhiêu giờ (tối đa 6)
  MOT_MAY: true,         // true = mỗi mã chỉ xem trên 1 máy cùng lúc (đăng nhập máy mới thì máy cũ bị thoát)
  MB_TOI_DA: 40          // file PDF lớn hơn số này (MB) sẽ báo lỗi
};

var TEN_THU_MUC_GOC = 'KHO TÀI LIỆU XEM ONLINE';
var TEN_BANG_TINH = 'QUYỀN XEM TÀI LIỆU';
var TEN_THU_MUC_PDF = '_ban_pdf_tu_dong';   // thư mục ẩn chứa bản PDF chuyển từ Word/PowerPoint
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

// ===== CHẠY MỘT LẦN: tạo thư mục gốc + bảng tính quyền xem =====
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
    q.getRange(1, 1, 1, 5).setValues([['Mã truy cập', 'Họ tên', 'Gói được xem (tên thư mục, cách bằng dấu phẩy; * = tất cả)', 'Hạn dùng (để trống = không hạn)', 'Ghi chú']]);
    q.getRange(2, 1, 1, 5).setValues([['thu123', 'Tài khoản thử của cô', '*', '', 'Xoá dòng này khi dùng thật']]);
    q.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#fde7d3');
    q.setFrozenRows(1);
    q.setColumnWidths(1, 5, 220);
    q.getRange('D:D').setNumberFormat('dd/mm/yyyy');
    var nk = bang.insertSheet('NhatKy');
    nk.getRange(1, 1, 1, 5).setValues([['Thời gian', 'Mã', 'Họ tên', 'Việc', 'Tài liệu']]).setFontWeight('bold');
    nk.setFrozenRows(1);
    p.setProperty('BANG_TINH', bang.getId());
  }
  Logger.log('Thư mục gốc (bỏ tài liệu vào đây): ' + thuMuc.getUrl());
  Logger.log('Bảng tính quyền xem: ' + bang.getUrl());
}

// ===== NHẬN YÊU CẦU TỪ TRANG XEM =====
function doGet() {
  return traVe({ ok: true, ten: 'Kho tài liệu xem online – máy chủ đang chạy' });
}

function doPost(e) {
  try {
    var yc = JSON.parse(e.postData.contents || '{}');
    if (yc.viec === 'dangNhap') return traVe(dangNhap(yc.ma));
    var phien = layPhien(yc.token);
    if (yc.viec === 'danhSach') return traVe(danhSach(phien, yc.id));
    if (yc.viec === 'moFile') return traVe(moFile(phien, yc.id, yc.token));
    if (yc.viec === 'dangXuat') { CacheService.getScriptCache().remove('t:' + yc.token); return traVe({ ok: true }); }
    throw new Error('Yêu cầu không hợp lệ.');
  } catch (err) {
    return traVe({ ok: false, loi: String(err && err.message || err) });
  }
}

function traVe(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ===== ĐĂNG NHẬP =====
function chuanHoa(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

function dangNhap(ma) {
  var maCH = chuanHoa(ma).replace(/\s/g, '');
  if (!maCH) throw new Error('Cô/em hãy nhập mã truy cập.');
  var p = PropertiesService.getScriptProperties();
  var bang = SpreadsheetApp.openById(p.getProperty('BANG_TINH'));
  var dong = bang.getSheetByName('QuyenXem').getDataRange().getValues();
  var hang = null;
  for (var i = 1; i < dong.length; i++) {
    if (chuanHoa(dong[i][0]).replace(/\s/g, '') === maCH) { hang = dong[i]; break; }
  }
  if (!hang) { Utilities.sleep(800); throw new Error('Mã truy cập không đúng.'); }
  var han = hang[3];
  if (han instanceof Date) {
    var cuoiNgay = new Date(han.getFullYear(), han.getMonth(), han.getDate(), 23, 59, 59);
    if (cuoiNgay < new Date()) throw new Error('Mã truy cập đã hết hạn. Liên hệ Ms. Minh Thư để gia hạn.');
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
  if (!goi.length) throw new Error('Mã này chưa được mở gói tài liệu nào.');

  var token = Utilities.getUuid();
  var phien = { ma: maCH, ten: String(hang[1] || ''), goi: goi.map(function (g) { return g.id; }) };
  var cache = CacheService.getScriptCache();
  var giay = Math.min(6, CAU_HINH.GIO_PHIEN) * 3600;
  cache.put('t:' + token, JSON.stringify(phien), giay);
  if (CAU_HINH.MOT_MAY) cache.put('m:' + maCH, token, giay);
  ghiNhatKy(phien, 'Đăng nhập', '');
  return { ok: true, token: token, ten: phien.ten, goi: goi, hetHan: Date.now() + giay * 1000 };
}

function layPhien(token) {
  var cache = CacheService.getScriptCache();
  var s = token && cache.get('t:' + token);
  if (!s) throw new Error('HET_PHIEN');
  var phien = JSON.parse(s);
  if (CAU_HINH.MOT_MAY && cache.get('m:' + phien.ma) !== token) throw new Error('MAY_KHAC');
  return phien;
}

// ===== KIỂM TRA TÀI LIỆU CÓ NẰM TRONG GÓI ĐƯỢC XEM =====
function thuocGoi(muc, phien) {
  var hangDoi = [muc], daXem = {}, buoc = 0;
  while (hangDoi.length && buoc < 60) {
    var x = hangDoi.shift(); buoc++;
    var id = x.getId();
    if (daXem[id]) continue;
    daXem[id] = 1;
    if (phien.goi.indexOf(id) >= 0) return true;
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
  if (!thuocGoi(tm, phien)) throw new Error('Mã của cô/em không được xem thư mục này.');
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
  if (!thuocGoi(tep, phien)) throw new Error('Mã của cô/em không được xem tài liệu này.');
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
  var p = PropertiesService.getScriptProperties();
  var goc = DriveApp.getFolderById(p.getProperty('THU_MUC_GOC'));
  var itTm = goc.getFoldersByName(TEN_THU_MUC_PDF);
  var tmPdf = itTm.hasNext() ? itTm.next() : goc.createFolder(TEN_THU_MUC_PDF);
  var tenPdf = tep.getId() + '_' + tep.getLastUpdated().getTime() + '.pdf';
  var co = tmPdf.getFilesByName(tenPdf);
  if (co.hasNext()) return co.next().getBlob();
  var dich = mime.indexOf('presentation') >= 0 || mime === 'application/vnd.ms-powerpoint'
    ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.document';
  var tam = Drive.Files.copy({ name: '_tam_' + tep.getName(), mimeType: dich, parents: [tmPdf.getId()] }, tep.getId());
  var pdf = DriveApp.getFileById(tam.id).getAs(MIME_PDF).setName(tenPdf);
  DriveApp.getFileById(tam.id).setTrashed(true);
  // xoá bản PDF cũ của cùng file (khi cô sửa file gốc)
  var cu = tmPdf.searchFiles('title contains "' + tep.getId() + '_"');
  while (cu.hasNext()) cu.next().setTrashed(true);
  tmPdf.createFile(pdf);
  return pdf;
}

function ghiNhatKy(phien, viec, taiLieu) {
  try {
    var bang = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('BANG_TINH'));
    bang.getSheetByName('NhatKy').appendRow([new Date(), phien.ma, phien.ten, viec, taiLieu]);
  } catch (e) { /* không chặn việc xem nếu ghi nhật ký lỗi */ }
}
