/**
 * KHO TÀI LIỆU XEM ONLINE – Grow with English · Ms. Minh Thư
 * Máy chủ Apps Script: đọc tài liệu trong Google Drive của cô, chỉ cho EMAIL + MẬT KHẨU do cô cấp
 * (trong bảng tính QUYỀN XEM TÀI LIỆU) đăng nhập, gửi nội dung (đã xáo trộn) cho trang xem.
 * Link Drive KHÔNG bao giờ lộ ra ngoài, file trên Drive vẫn để chế độ RIÊNG TƯ.
 *
 * Cài đặt: xem HUONG-DAN.md (chạy hàm caiDatLanDau, rồi Triển khai → Ứng dụng web).
 * Sửa code xong: chạy lại caiDatLanDau, rồi
 * Deploy → Manage deployments → ✏️ → Version: New version → Deploy.
 */

// ===== CÀI ĐẶT =====
var CAU_HINH = {
  NGAY_PHIEN: 7,         // đăng nhập 1 lần dùng được bao nhiêu ngày trên máy đó
  MOT_MAY: true,         // true = mỗi email chỉ xem trên 1 máy cùng lúc (đăng nhập máy mới thì máy cũ bị thoát)
  SAI_TOI_DA: 5,         // nhập sai mật khẩu bao nhiêu lần thì khoá tạm
  PHUT_KHOA: 15,         // khoá tạm bao nhiêu phút
  GIO_MO_GOI: 3,         // nhập đúng mật khẩu 4 số của gói thì dùng được bao nhiêu giờ (tối đa 6)
  MB_TOI_DA: 40          // file PDF lớn hơn số này (MB) sẽ báo lỗi
};

var TEN_THU_MUC_GOC = 'KHO TÀI LIỆU XEM ONLINE';
var TEN_BANG_TINH = 'QUYỀN XEM TÀI LIỆU';
var TEN_THU_MUC_PDF = '_ban_pdf_tu_dong';   // thư mục ẩn chứa bản PDF chuyển từ Word/PowerPoint
// Cột trang QuyenXem: A Email | B Mật khẩu | C Họ tên | D Gói được xem | E Hạn dùng | F Ghi chú
var TIEU_DE_COT = ['Email được cấp', 'Mật khẩu', 'Họ tên', 'Gói được xem (tên thư mục, cách bằng dấu phẩy; * = tất cả)', 'Hạn dùng (để trống = không hạn)', 'Ghi chú'];
var COT = { EMAIL: 0, MK: 1, TEN: 2, GOI: 3, HAN: 4 };
var MIME_PDF = 'application/pdf';
var MIME_HO_TRO = {
  'application/pdf': 'pdf',
  'application/vnd.google-apps.document': 'gdoc',
  'application/vnd.google-apps.presentation': 'gslide',
  'application/vnd.google-apps.spreadsheet': 'gsheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word',
  'application/msword': 'word',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'ppt',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/json': 'baigiang'      // bài giảng trình chiếu: file tên đuôi .baigiang.json (dựng bằng build-web.js)
};
var DUOI_BAI_GIANG = /\.baigiang\.json$/i;
function loaiTep(t) {
  var loai = MIME_HO_TRO[t.getMimeType()];
  if (!loai && DUOI_BAI_GIANG.test(t.getName())) loai = 'baigiang';   // Drive đôi khi nhận .json là text/plain
  if (loai === 'baigiang' && !DUOI_BAI_GIANG.test(t.getName())) return null;
  return loai || null;
}

// ===== CHẠY: lần đầu tạo thư mục + bảng tính; các lần sau chỉ cập nhật bảng tính =====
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
    bang.getSheets()[0].setName('QuyenXem');
    var nk = bang.insertSheet('NhatKy');
    nk.getRange(1, 1, 1, 5).setValues([['Thời gian', 'Email', 'Họ tên', 'Việc', 'Tài liệu']]).setFontWeight('bold');
    nk.setFrozenRows(1);
    p.setProperty('BANG_TINH', bang.getId());
  }
  var q = bang.getSheetByName('QuyenXem');
  // Bảng tạo từ bản cũ chưa có cột Mật khẩu → chèn cột B (dữ liệu cũ dời sang phải, không mất)
  if (String(q.getRange('B1').getValue()) !== 'Mật khẩu') q.insertColumnAfter(1);
  q.getRange(1, 1, 1, 6).setValues([TIEU_DE_COT]).setFontWeight('bold').setBackground('#fde7d3');
  q.setFrozenRows(1);
  q.setColumnWidth(1, 240); q.setColumnWidth(2, 140); q.setColumnWidth(3, 180);
  q.setColumnWidth(4, 320); q.setColumnWidth(5, 170); q.setColumnWidth(6, 200);
  q.getRange('B:B').setNumberFormat('@');            // mật khẩu luôn là chữ (giữ số 0 ở đầu)
  q.getRange('E:E').setNumberFormat('dd/mm/yyyy');
  var nk2 = bang.getSheetByName('NhatKy');
  if (nk2 && String(nk2.getRange('B1').getValue()) !== 'Email') nk2.getRange('B1').setValue('Email');
  taoTrangPin(bang);
  docPin(true);
  // Hẹn giờ 30 phút/lần tự chuyển sẵn file Word/PowerPoint mới sang PDF → người xem mở lần đầu nhanh hơn
  var coHen = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'chuanBiPdf'; });
  if (!coHen) ScriptApp.newTrigger('chuanBiPdf').timeBased().everyMinutes(30).create();
  Logger.log('Thư mục gốc (bỏ tài liệu vào đây): ' + thuMuc.getUrl());
  Logger.log('Bảng tính quyền xem: ' + bang.getUrl());
}

// ===== NHẬN YÊU CẦU TỪ TRANG XEM =====
function doGet() {
  return traVe({ ok: true, ten: 'Kho tài liệu xem online – máy chủ đang chạy', phienBan: '2026-12-24-goi-moi', coTrangPin: coTrangPin() });
}

function doPost(e) {
  try {
    var yc = JSON.parse(e.postData.contents || '{}');
    if (yc.viec === 'dangNhap') return traVe(dangNhap(yc.email, yc.matKhau));
    if (yc.viec === 'dangXuat') { xoaPhien(yc.token); return traVe({ ok: true }); }
    if (yc.viec === 'moTheoMa') return traVe(moTheoMa(yc.ma));
    var phien = layPhien(yc.token, yc.viec === 'kiemPhien');   // mở trang = đọc lại quyền + gói mới ngay
    if (yc.viec === 'danhSach') return traVe(danhSach(phien, yc.id, yc.vaoGoi, yc.pin));
    if (yc.viec === 'moFile') return traVe(moFile(phien, yc.id, yc.token));
    if (yc.viec === 'ghiXem') return traVe(ghiXem(phien, yc.id));
    if (yc.viec === 'kiemPhien') return traVe({ ok: true, ten: phien.ten, email: phien.ma, goi: phien.dsGoi });
    throw new Error('Yêu cầu không hợp lệ.');
  } catch (err) {
    return traVe({ ok: false, loi: String(err && err.message || err) });
  }
}

function traVe(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ===== QUYỀN XEM THEO EMAIL + MẬT KHẨU =====
function chuanHoa(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
function chuanEmail(s) { return String(s || '').toLowerCase().replace(/\s/g, ''); }
function bam(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'gwe-tl|' + s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// Tìm email trong bảng QuyenXem → {email, ten, mk, goi:[{id,ten}]}; báo lỗi nếu không có / hết hạn / chưa có gói
function timQuyen(email) {
  var p = PropertiesService.getScriptProperties();
  var dong = SpreadsheetApp.openById(p.getProperty('BANG_TINH')).getSheetByName('QuyenXem').getDataRange().getValues();
  var hang = null;
  for (var i = 1; i < dong.length; i++) {
    if (chuanEmail(dong[i][COT.EMAIL]) === email) { hang = dong[i]; break; }
  }
  if (!hang) throw new Error('Email hoặc mật khẩu không đúng.');
  var han = hang[COT.HAN];
  if (han instanceof Date) {
    var cuoiNgay = new Date(han.getFullYear(), han.getMonth(), han.getDate(), 23, 59, 59);
    if (cuoiNgay < new Date()) throw new Error('Quyền xem của email này đã hết hạn. Liên hệ Ms. Minh Thư để gia hạn.');
  }
  var goc = DriveApp.getFolderById(p.getProperty('THU_MUC_GOC'));
  var muon = String(hang[COT.GOI] || '').split(',').map(chuanHoa).filter(String);
  var tatCa = muon.indexOf('*') >= 0 || muon.indexOf('tat ca') >= 0;
  var goi = [];
  var it = goc.getFolders();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().charAt(0) === '_') continue;
    if (tatCa || muon.indexOf(chuanHoa(f.getName())) >= 0) goi.push({ id: f.getId(), ten: f.getName() });
  }
  goi.sort(soSanhTen);
  return { email: email, ten: String(hang[COT.TEN] || ''), mk: String(hang[COT.MK] == null ? '' : hang[COT.MK]).trim(), goi: goi };
}

function dangNhap(emailNhap, matKhauNhap) {
  var email = chuanEmail(emailNhap);
  var mk = String(matKhauNhap || '').trim();
  if (!email || !mk) throw new Error('Hãy nhập email và mật khẩu.');
  var cache = CacheService.getScriptCache();
  var sai = +(cache.get('sai:' + email) || 0);
  if (sai >= CAU_HINH.SAI_TOI_DA) throw new Error('Nhập sai quá ' + CAU_HINH.SAI_TOI_DA + ' lần. Thử lại sau ' + CAU_HINH.PHUT_KHOA + ' phút.');
  var quyen;
  try {
    quyen = timQuyen(email);
    if (!quyen.mk || quyen.mk !== mk) throw new Error('Email hoặc mật khẩu không đúng.');
  } catch (e) {
    if (/không đúng/.test(e.message)) {
      sai++;
      cache.put('sai:' + email, String(sai), CAU_HINH.PHUT_KHOA * 60);
      Utilities.sleep(700);
      if (sai >= CAU_HINH.SAI_TOI_DA) throw new Error('Nhập sai quá ' + CAU_HINH.SAI_TOI_DA + ' lần. Thử lại sau ' + CAU_HINH.PHUT_KHOA + ' phút.');
      throw new Error('Email hoặc mật khẩu không đúng. Còn ' + (CAU_HINH.SAI_TOI_DA - sai) + ' lần thử.');
    }
    throw e;
  }
  cache.remove('sai:' + email);
  if (!quyen.goi.length) throw new Error('Email này chưa được mở gói tài liệu nào.');

  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var het = Date.now() + CAU_HINH.NGAY_PHIEN * 86400000;
  var phien = { ma: email, ten: quyen.ten, mk: bam(quyen.mk), goi: quyen.goi.map(function (g) { return g.id; }), het: het };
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

// Mỗi yêu cầu: kiểm tra phiên; cứ 10 phút đọc lại bảng tính — cô xoá dòng, đổi mật khẩu hay đổi gói là có hiệu lực
function layPhien(token, docLai) {
  if (!token) throw new Error('HET_PHIEN');
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('t:' + token);
  if (!s) throw new Error(CacheService.getScriptCache().get('bi:' + token) ? 'MAY_KHAC' : 'HET_PHIEN');
  var phien = JSON.parse(s);
  if (phien.het < Date.now()) { xoaPhien(token); throw new Error('HET_PHIEN'); }
  if (CAU_HINH.MOT_MAY && props.getProperty('m:' + phien.ma) !== token) {
    xoaPhien(token); throw new Error('MAY_KHAC');
  }
  var cache = CacheService.getScriptCache();
  if (docLai || !cache.get('kt:' + token)) {
    var quyen;
    try { quyen = timQuyen(phien.ma); } catch (e) {
      if (!/không đúng|hết hạn/.test(e.message)) throw e;   // Google lỗi tạm thời: chặn lần này, không xoá phiên
      xoaPhien(token); throw new Error('HET_QUYEN');
    }
    if (!quyen.goi.length || bam(quyen.mk) !== phien.mk) { xoaPhien(token); throw new Error('HET_QUYEN'); }
    phien.ten = quyen.ten;
    phien.goi = quyen.goi.map(function (g) { return g.id; });
    props.setProperty('t:' + token, JSON.stringify(phien));
    cache.put('kt:' + token, '1', 600);
    phien.dsGoi = quyen.goi;   // [{id, ten}] – chỉ trả về trang, không lưu vào phiên
  }
  return phien;
}

// ===== MẬT KHẨU 4 SỐ CỦA TỪNG GÓI (trang MatKhauGoi trong bảng tính) =====
// Cột: A Gói (tên thư mục) | B Mật khẩu 4 số | C Tự đổi sau mấy ngày (trống = không tự đổi) | D Ngày đổi gần nhất
// Gói không có dòng ở đây thì không hỏi mật khẩu. Xoá dòng = bỏ mật khẩu của gói.
var TRANG_PIN = 'MatKhauGoi';
function taoTrangPin(bang) {
  if (bang.getSheetByName(TRANG_PIN)) return;
  var s = bang.insertSheet(TRANG_PIN);
  s.getRange('B:B').setNumberFormat('@');            // giữ số 0 ở đầu
  s.getRange('D:D').setNumberFormat('dd/mm/yyyy hh:mm');
  s.getRange(1, 1, 1, 4).setValues([['Gói (tên thư mục)', 'Mật khẩu 4 số', 'Tự đổi sau mấy ngày (trống = không tự đổi)', 'Ngày đổi gần nhất (máy tự ghi)']])
    .setFontWeight('bold').setBackground('#fde7d3');
  s.getRange(2, 1, 1, 3).setValues([['BÀI GIẢNG TRÌNH CHIẾU', '', 7]]);
  s.setFrozenRows(1);
  s.setColumnWidth(1, 280); s.setColumnWidth(2, 140); s.setColumnWidth(3, 300); s.setColumnWidth(4, 230);
}
// Chỉ báo đã có trang MatKhauGoi hay chưa (không lộ mật khẩu) – để kiểm tra sau khi Deploy
function coTrangPin() {
  try { return !!SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('BANG_TINH')).getSheetByName(TRANG_PIN); }
  catch (e) { return false; }
}
function pinMoi(cu) {
  var so;
  do { so = ('000' + parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16) % 10000).slice(-4); } while (so === cu);
  return so;
}
// Trả về {tên gói đã chuẩn hoá: mật khẩu}; tới hạn thì đổi mật khẩu mới và ghi lại vào bảng.
// Cô tự gõ mật khẩu khác thì số ngày được đếm lại từ lúc đó.
function docPin(docLai) {
  var cache = CacheService.getScriptCache();
  var luu = docLai ? null : cache.get('pinGoi');
  if (luu) return JSON.parse(luu);
  var khoa = LockService.getScriptLock();
  khoa.waitLock(15000);
  try {
    var p = PropertiesService.getScriptProperties();
    var s = SpreadsheetApp.openById(p.getProperty('BANG_TINH')).getSheetByName(TRANG_PIN);
    var kq = {};
    if (s) {
      var vung = s.getDataRange(), gt = vung.getValues(), hien = vung.getDisplayValues();
      var nho = JSON.parse(p.getProperty('PIN_DA_BIET') || '{}'), nhoMoi = {}, bay = new Date();
      for (var i = 1; i < gt.length; i++) {
        var ten = chuanHoa(gt[i][0]);
        if (!ten) continue;
        var pin = String(hien[i][1] || '').trim(), ngay = +gt[i][2] || 0, luc = gt[i][3];
        if (/^\d{1,3}$/.test(pin)) pin = ('000' + pin).slice(-4);
        if (!pin && !ngay) continue;
        var doi = !pin;
        if (pin && ngay) {
          if (nho[ten] !== bam(pin) || !(luc instanceof Date)) s.getRange(i + 1, 4).setValue(bay);
          else if (bay - luc >= ngay * 86400000) doi = true;
        }
        if (doi) {
          pin = pinMoi(pin);
          s.getRange(i + 1, 2).setNumberFormat('@').setValue(pin);
          s.getRange(i + 1, 4).setValue(bay);
        }
        kq[ten] = pin; nhoMoi[ten] = bam(pin);
      }
      SpreadsheetApp.flush();
      p.setProperty('PIN_DA_BIET', JSON.stringify(nhoMoi));
    }
    cache.put('pinGoi', JSON.stringify(kq), 60);
    return kq;
  } finally { khoa.releaseLock(); }
}
function pinCuaGoi(idGoi, docLai) {
  var bang = docPin(docLai);
  if (!Object.keys(bang).length) return '';
  return bang[chuanHoa(DriveApp.getFolderById(idGoi).getName())] || '';
}
// Chặn nếu gói chứa tài liệu có mật khẩu mà người xem chưa nhập
function canPin(idGoi, phien) {
  var pin = pinCuaGoi(idGoi);
  if (pin && CacheService.getScriptCache().get('moGoi:' + phien.ma + ':' + idGoi) !== bam(phien.het + '|' + pin)) throw new Error('CAN_PIN');
}
function nhapPin(idGoi, phien, nhap) {
  var cache = CacheService.getScriptCache(), kSai = 'saiPin:' + phien.ma + ':' + idGoi;
  var sai = +(cache.get(kSai) || 0);
  if (sai >= CAU_HINH.SAI_TOI_DA) throw new Error('Nhập sai quá ' + CAU_HINH.SAI_TOI_DA + ' lần. Thử lại sau ' + CAU_HINH.PHUT_KHOA + ' phút.');
  var pin = pinCuaGoi(idGoi, true);
  if (!pin) return;
  if (String(nhap) !== pin) {
    sai++;
    cache.put(kSai, String(sai), CAU_HINH.PHUT_KHOA * 60);
    ghiNhatKy(phien, 'Nhập sai mật khẩu gói', '');
    if (sai >= CAU_HINH.SAI_TOI_DA) throw new Error('Nhập sai quá ' + CAU_HINH.SAI_TOI_DA + ' lần. Thử lại sau ' + CAU_HINH.PHUT_KHOA + ' phút.');
    throw new Error('Mật khẩu không đúng. Còn ' + (CAU_HINH.SAI_TOI_DA - sai) + ' lần thử.');
  }
  cache.remove(kSai);
  cache.put('moGoi:' + phien.ma + ':' + idGoi, bam(phien.het + '|' + pin), Math.min(CAU_HINH.GIO_MO_GOI, 6) * 3600);
}

// ===== KIỂM TRA TÀI LIỆU CÓ NẰM TRONG GÓI ĐƯỢC XEM (trả về id gói, hoặc null) =====
function thuocGoi(muc, phien) {
  var cache = CacheService.getScriptCache();
  var daBiet = cache.get('goiCua:' + muc.getId());
  if (daBiet) return phien.goi.indexOf(daBiet) >= 0 ? daBiet : null;
  var hangDoi = [muc], daXem = {}, buoc = 0;
  while (hangDoi.length && buoc < 60) {
    var x = hangDoi.shift(); buoc++;
    var id = x.getId();
    if (daXem[id]) continue;
    daXem[id] = 1;
    if (phien.goi.indexOf(id) >= 0) { cache.put('goiCua:' + muc.getId(), id, 3600); return id; }
    var cha = x.getParents();
    while (cha.hasNext()) hangDoi.push(cha.next());
  }
  return null;
}

function soSanhTen(a, b) {
  return String(a.ten).localeCompare(String(b.ten), 'vi', { numeric: true, sensitivity: 'base' });
}

// ===== DANH SÁCH THƯ MỤC / FILE =====
// vaoGoi = vừa bấm vào gói từ trang chính → gói có mật khẩu thì luôn hỏi lại
function danhSach(phien, id, vaoGoi, pin) {
  var tm = DriveApp.getFolderById(id);
  var idGoi = thuocGoi(tm, phien);
  if (!idGoi) throw new Error('Email của bạn không được xem thư mục này.');
  if (pin) nhapPin(idGoi, phien, pin);
  else if (vaoGoi && pinCuaGoi(idGoi)) throw new Error('CAN_PIN');
  canPin(idGoi, phien);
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
    var loai = loaiTep(t);
    if (!loai || t.getName().charAt(0) === '_') continue;
    tep.push({ id: t.getId(), ten: t.getName().replace(DUOI_BAI_GIANG, '').replace(/\.(pdf|docx?|pptx?)$/i, ''), loai: loai, ngay: t.getLastUpdated().getTime() });
  }
  thuMuc.sort(soSanhTen); tep.sort(soSanhTen);
  return { ok: true, ten: tm.getName(), thuMuc: thuMuc, tep: tep };
}

// ===== MỞ FILE: chuyển sang PDF, xáo trộn đầu/cuối rồi gửi đi =====
function moFile(phien, id, token) {
  var tep = DriveApp.getFileById(id);
  var loai = loaiTep(tep);
  if (!loai) throw new Error('Loại file này chưa xem được.');
  var idGoi = thuocGoi(tep, phien);
  if (!idGoi) throw new Error('Email của bạn không được xem tài liệu này.');
  canPin(idGoi, phien);
  if (loai === 'baigiang') {
    ghiNhatKy(phien, 'Mở bài giảng', tep.getName());
    return { ok: true, loai: 'baigiang', ten: tep.getName().replace(DUOI_BAI_GIANG, ''), noiDung: tep.getBlob().getDataAsString('UTF-8') };
  }
  var blob = layPdf(tep);
  var bytes = blob.getBytes();
  if (bytes.length > CAU_HINH.MB_TOI_DA * 1048576) throw new Error('File quá lớn để xem online. Hãy tách nhỏ file.');
  xaoTron(bytes, token + '|' + id);
  ghiNhatKy(phien, 'Xem', tep.getName());
  return { ok: true, ten: tep.getName().replace(/\.(pdf|docx?|pptx?)$/i, ''), duLieu: Utilities.base64Encode(bytes) };
}

// ===== MỞ THEO MÃ (học sinh gõ mã ở nhà sách, KHÔNG cần đăng nhập) =====
// Chỉ mở file trong KHO TÀI LIỆU XEM ONLINE có tên BẮT ĐẦU bằng mã, ví dụ "HK12D1 - Đề ôn HKI lớp 12 số 1 (HS).docx".
// Mã: 4–30 kí tự, có cả chữ và số (không dấu). File không có mã ở đầu tên thì không ai mở được bằng mã.
function chuanMa(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 30); }
function tenCoMa(ten, ma) {
  var t = String(ten).trim().toUpperCase();
  return t.indexOf(ma) === 0 && !/[A-Z0-9]/.test(t.charAt(ma.length));
}
function namTrongKho(tep, idGoc) {
  var hangDoi = [tep], daXem = {}, buoc = 0;
  while (hangDoi.length && buoc < 60) {
    var x = hangDoi.shift(); buoc++;
    var id = x.getId();
    if (daXem[id]) continue;
    daXem[id] = 1;
    if (x !== tep && x.getName().charAt(0) === '_') continue;   // bỏ thư mục ẩn (_ban_pdf_tu_dong…)
    if (id === idGoc) return true;
    var cha = x.getParents();
    while (cha.hasNext()) hangDoi.push(cha.next());
  }
  return false;
}
// Bảng "Tài liệu theo mã | TÀI LIỆU CHIA SẺ CỘNG ĐỒNG": A Mã | B Tên tài liệu | C Link Drive (file của cô).
// Cô thêm 1 dòng là học sinh gõ mã ở nhà sách xem được ngay (chỉ xem, không tải, không in).
var BANG_MA_ID = '1Kd4efqHWUXVKpamFsBgPTIY4M7itfZxWfV9DgMXI3UQ';
function maGon(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function timTrongBangMa(ma) {
  var can = maGon(ma);
  var dong = SpreadsheetApp.openById(BANG_MA_ID).getSheets()[0].getDataRange().getDisplayValues();
  for (var i = 1; i < dong.length; i++) {
    if (maGon(dong[i][0]) !== can) continue;
    var id = (/\/d\/([\w-]{20,})/.exec(dong[i][2]) || /[?&]id=([\w-]{20,})/.exec(dong[i][2]) || [])[1];
    if (!id) throw new Error('Tài liệu mã ' + ma + ' chưa có link đúng. Em nhắn Ms qua Zalo nhé.');
    var tep = DriveApp.getFileById(id);
    if (tep.isTrashed() || !MIME_HO_TRO[tep.getMimeType()] || loaiTep(tep) === 'baigiang') throw new Error('Tài liệu mã ' + ma + ' chưa xem được. Em nhắn Ms qua Zalo nhé.');
    return { tep: tep, tenBang: String(dong[i][1] || '').trim() };
  }
  return null;
}
function moTheoMa(maNhap) {
  var ma = chuanMa(maNhap);
  if (!/^[A-Z0-9._-]{3,30}$/.test(ma)) throw new Error('Mã tài liệu không đúng. Em kiểm tra lại mã Ms gửi nhé.');
  var cache = CacheService.getScriptCache();
  var sai = +(cache.get('maSai') || 0);
  if (sai >= 40) throw new Error('Có quá nhiều lần nhập sai mã. Em thử lại sau ít phút nhé.');
  var idGoc = PropertiesService.getScriptProperties().getProperty('THU_MUC_GOC');
  var tep = timTrongBangMa(ma), tenHien = '';
  if (tep) { tenHien = tep.tenBang; tep = tep.tep; }
  if (!tep) {
    var it = DriveApp.searchFiles('title contains "' + ma + '" and trashed = false');
    while (it.hasNext()) {
      var f = it.next();
      if (MIME_HO_TRO[f.getMimeType()] && loaiTep(f) !== 'baigiang' && tenCoMa(f.getName(), ma) && namTrongKho(f, idGoc)) { tep = f; break; }
    }
  }
  if (!tep) {
    cache.put('maSai', String(sai + 1), 300);
    throw new Error('Không tìm thấy tài liệu mã ' + ma + '. Em kiểm tra lại mã hoặc nhắn Ms qua Zalo nhé.');
  }
  var bytes = layPdf(tep).getBytes();
  if (bytes.length > CAU_HINH.MB_TOI_DA * 1048576) throw new Error('File quá lớn để xem online. Hãy tách nhỏ file.');
  xaoTron(bytes, 'ma|' + ma + '|' + tep.getId());
  ghiNhatKy({ ma: '(mã ' + ma + ')', ten: 'Xem không đăng nhập' }, 'Xem theo mã', tep.getName());
  return { ok: true, id: tep.getId(), ten: tenHien || tep.getName().replace(/^\S+\s*[-–:·]?\s*/, '').replace(/\.(pdf|docx?|pptx?)$/i, ''), duLieu: Utilities.base64Encode(bytes) };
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

// Người xem mở file từ bản đã lưu trên máy: vẫn kiểm quyền + ghi nhật ký
function ghiXem(phien, id) {
  var tep = DriveApp.getFileById(id);
  var idGoi = thuocGoi(tep, phien);
  if (!idGoi) throw new Error('Email của bạn không được xem tài liệu này.');
  canPin(idGoi, phien);
  ghiNhatKy(phien, 'Xem (bản đã lưu trên máy)', tep.getName());
  return { ok: true };
}

// Chạy tự động 30 phút/lần (hẹn giờ tạo trong caiDatLanDau): chuyển sẵn Word/PowerPoint sang PDF
function chuanBiPdf() {
  try { docPin(true); } catch (e) { Logger.log('Chưa kiểm được mật khẩu gói: ' + e); }   // tới hạn thì đổi mật khẩu 4 số
  var batDau = Date.now();
  var goc = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('THU_MUC_GOC'));
  var hangDoi = [goc], daLam = 0;
  while (hangDoi.length && Date.now() - batDau < 4 * 60 * 1000) {
    var tm = hangDoi.shift();
    var con = tm.getFolders();
    while (con.hasNext()) { var c = con.next(); if (c.getName().charAt(0) !== '_') hangDoi.push(c); }
    var tep = tm.getFiles();
    while (tep.hasNext() && Date.now() - batDau < 4 * 60 * 1000) {
      var t = tep.next(), loai = MIME_HO_TRO[t.getMimeType()];
      if (loai !== 'word' && loai !== 'ppt') continue;
      try { layPdf(t); daLam++; } catch (e) { Logger.log('Không chuyển được ' + t.getName() + ': ' + e); }
    }
  }
  Logger.log('Đã kiểm tra/chuyển ' + daLam + ' file Word/PowerPoint.');
}
