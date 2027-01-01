/* Đổi tên file kỹ thuật (G12_NP_U6_Bai giang ngu phap Causatives) thành tên dễ đọc để HIỂN THỊ. File trên Drive giữ nguyên tên.
   tenDep(ten) → { t: tiêu đề, p: dòng phụ, so: số hiện trong ô (Unit, số đề, số bài), the: nhãn GV/HS/Đề/Đáp án } ; không nhận ra mẫu nào thì giữ tên cũ. */
(function () {
  'use strict';
  var TU = [   // cụm không dấu → có dấu (cụm dài đứng trước)
    ['Trac nghiem tu vung', 'Trắc nghiệm từ vựng'], ['Doc dien va Doc hieu', 'Đọc điền và Đọc hiểu'], ['Tong on nang cao', 'Tổng ôn nâng cao'],
    ['On tap cuoi HKI theo dang', 'Ôn tập cuối HKI theo dạng'], ['On tap cuoi HK1 cum tu', 'Ôn tập cuối HK1: cụm từ'], ['On tap cuoi HK1', 'Ôn tập cuối HK1'], ['On tap theo dang bai', 'Ôn tập theo dạng bài'],
    ['De cuong on tap cuoi HK1', 'Đề cương ôn tập cuối HK1'], ['Kiem tra cuoi HK1', 'Kiểm tra cuối HK1'], ['Tong on cuoi HK1', 'Tổng ôn cuối HK1'], ['Kiem tra dinh ki lan', 'Kiểm tra định kì lần'],
    ['Kiem tra Tu vung & Bai doc', 'Kiểm tra Từ vựng & Bài đọc'], ['Kiem tra Tu vung', 'Kiểm tra Từ vựng'], ['Kiem tra Ngu phap', 'Kiểm tra Ngữ pháp'], ['Kiem tra cum tu', 'Kiểm tra cụm từ'], ['Kiem tra', 'Kiểm tra'],
    ['Tu vung & Bai doc', 'Từ vựng & Bài đọc'], ['bai luyen tap', 'bài luyện tập'], ['Ly thuyet va 4 bai luyen', 'Lý thuyết và 4 bài luyện'], ['Bai soan mau', 'Bài soạn mẫu'], ['cuoi HK1', 'cuối HK1'],
    ['Nen tang mo ta bieu do', 'Nền tảng mô tả biểu đồ'], ['Bieu do duong', 'Biểu đồ đường'], ['Bang so lieu', 'Bảng số liệu'], ['Bieu do tron', 'Biểu đồ tròn'], ['Bieu do cot tinh', 'Biểu đồ cột tĩnh'], ['Ban do', 'Bản đồ'], ['Quy trinh', 'Quy trình'],
    ['Nen tang Paraphrase va phat trien y', 'Nền tảng: Paraphrase và phát triển ý'], ['Mo bai va Ket bai', 'Mở bài và Kết bài'], ['Loi va Hai', 'Lợi và Hại'], ['Dong y hay Khong', 'Đồng ý hay Không'], ['Hai quan diem', 'Hai quan điểm'], ['Nguyen nhan va Giai phap', 'Nguyên nhân và Giải pháp'], ['Tong hop', 'Tổng hợp'],
    ['on tap cuoi HKI theo dang', 'cuối HKI theo dạng'], ['xao tron', 'xáo trộn'], ['Co ban', 'Cơ bản'], ['OnTapCuoiHK1', 'Ôn tập cuối HK1'], ['CuoiHK1', 'Cuối HK1'], ['BaiTapTheoUnit', 'Bài tập theo Unit'], ['DeTongHop', 'Đề tổng hợp'], ['DeKiemTra', 'Đề kiểm tra'], ['Le Minh Xuan', 'Lê Minh Xuân'],
    ['DIEN CAU', 'Điền câu'], ['ON TAP', 'Ôn tập'], ['Chuyen Anh TPHCM', 'Chuyên Anh TP.HCM'], ['Chuyen Anh', 'Chuyên Anh'],
    ['Chuyen Huynh Man Dat', 'Chuyên Huỳnh Mẫn Đạt'], ['Tran Nguyen Han Hai Phong', 'Trần Nguyên Hãn, Hải Phòng'], ['Quang Trung Ha Noi', 'Quang Trung, Hà Nội'], ['Ta Quang Buu Ha Noi', 'Tạ Quang Bửu, Hà Nội'], ['Chuyen Son Tay Ha Noi', 'Chuyên Sơn Tây, Hà Nội'],
    ['So GDDT Hung Yen', 'Sở GDĐT Hưng Yên'], ['Cum THPT Hai Phong', 'Cụm THPT Hải Phòng'], ['Hiep Hoa so 2 Bac Ninh', 'Hiệp Hòa số 2, Bắc Ninh'], ['SHCM Phu Tho', 'SHCM Phú Thọ'],
    ['Ninh Binh', 'Ninh Bình'], ['Thanh Hoa', 'Thanh Hóa'], ['Dong Nai', 'Đồng Nai'], ['Bac Ninh', 'Bắc Ninh'], ['Ha Tinh', 'Hà Tĩnh'], ['Hai Phong', 'Hải Phòng'], ['Hung Yen', 'Hưng Yên'], ['Phu Tho', 'Phú Thọ'], ['Quang Tri', 'Quảng Trị'], ['Thai Nguyen', 'Thái Nguyên']
  ];
  function dau(s) { TU.forEach(function (x) { s = s.split(x[0]).join(x[1]); }); return s.replace(/\bL(\d)\b/, 'lần $1').replace(/\bDe ?(\d+)/g, 'Đề $1'); }
  var MON = { TV: 'Từ vựng', NP: 'Ngữ pháp', TVNP: 'Từ vựng + Ngữ pháp' };
  function so(x) { return String(parseInt(x, 10)); }

  window.tenDep = function (goc) {
    var s = goc.replace(/\.(baigiang\.json|docx?|pdf|pptx?)$/i, '').replace(/^(Copy of )+/i, '').replace(/ \(\d\)$/, '').trim(), the = '', m;
    var nhan = [[/\s*[(_]\s*(GV[^)]*|Dap ?an|DapAn)\)?$/i, function (x) { return /^GV/i.test(x) ? 'Bản GV' : 'Đáp án'; }], [/\s*\((HS)\)$/, function () { return 'Bản HS'; }], [/\s*\((De)\)$/, function () { return 'Đề'; }]];
    nhan.some(function (n) { var k = n[0].exec(s); if (!k) return false; the = n[1](k[1]); s = s.slice(0, k.index); return true; });
    function ra(t, p, n) { return { t: t, p: p || '', so: n || '', the: the }; }

    if ((m = /^G(\d+)_(TV|NP)_U([\d-]+)_Sua bai kiem tra$/.exec(s))) return ra('Sửa bài kiểm tra ' + (m[2] === 'TV' ? 'Từ vựng & Bài đọc' : 'Ngữ pháp'), 'Khối ' + m[1] + ' · Unit ' + m[3], m[2] === 'TV' ? 'TV' : 'NP');
    if ((m = /^(?:G(\d+)|FCE(\d+))_TV_U([\d-]+)_Bai giang tu vung$/.exec(s))) return ra('Từ vựng Unit ' + m[3], m[1] ? 'Khối ' + m[1] : 'FCE · Quyển ' + m[2], m[3]);
    if ((m = /^G(\d+)_NP_U([\d-]+)_Bai giang ngu phap (.+)$/.exec(s))) return ra(m[3], 'Ngữ pháp · Khối ' + m[1] + ' · Unit ' + m[2], m[2]);
    if ((m = /^LAYGOC_NP_CD(\d+)_Bai giang ngu phap (.+)$/.exec(s))) return ra(m[2], 'Ngữ pháp lấy gốc · Chuyên đề ' + so(m[1]), so(m[1]));
    if ((m = /^G(\d+)_DE_(TN\d+|DGNL) So (\d+)(?: - (.+))?_Bai giang sua de chi tiet$/.exec(s))) return ra('Đề số ' + so(m[3]) + (m[4] ? ': ' + dau(m[4]) : ''), m[2] === 'DGNL' ? 'Đánh giá năng lực' : 'Thi thử tốt nghiệp THPT ' + m[2].slice(2), so(m[3]));
    if ((m = /^G(\d+)_DE_Chuyen Anh (\d+)-(\d+) So (\d+) (.+)_Bai giang sua de chi tiet$/.exec(s))) return ra('Đề số ' + m[4] + ': ' + dau(m[5]), 'Thi vào lớp 10 chuyên Anh ' + m[2] + '–' + m[3], m[4]);
    if ((m = /^IELTS_SPEAKING_Q(\d)-(\d+) De (\d+)_(.+)$/.exec(s))) return ra(m[4], 'Speaking · Quý ' + m[1] + '/' + m[2] + ' · Đề ' + so(m[3]), so(m[3]));
    if ((m = /^IELTS_LISTENING_Unit (\d+)_(.+)$/.exec(s))) return ra(m[2], 'Listening · Unit ' + so(m[1]), so(m[1]));
    if ((m = /^IELTS_WRITING_Bai (\d+)_(Task \d) (.+)$/.exec(s))) return ra(dau(m[3]), 'Writing ' + m[2] + ' · Bài ' + m[1], m[1]);
    if ((m = /^IELTS_WRITING_(Task \d) Unit (\d+)_(.+)$/.exec(s))) return ra(m[3], 'Writing ' + m[1] + ' · Unit ' + m[2], m[2]);
    if ((m = /^IELTS_READING_(.+?)_(.+)$/.exec(s))) return ra(m[1], 'Reading · ' + dau(m[2]));
    if ((m = /^G(\d+)_(?:(TVNP|TV|NP|DE)_)?(?:U([\d-]+)_)?(.+)$/.exec(s))) {
      var x = dau(m[4].replace(/_Bai giang sua de chi tiet$/, '').replace(/_?Bai giang /, '_').replace(/^_/, '')).replace(/_U([\d-]+)/, ' Unit $1').replace(/_+/g, ' · ').trim();
      if (x === 'Kiểm tra' && MON[m[2]]) { x += ' ' + MON[m[2]]; m[2] = ''; }
      return ra(x.charAt(0).toUpperCase() + x.slice(1), ['Khối ' + m[1], m[3] && 'Unit ' + m[3], MON[m[2]]].filter(Boolean).join(' · '), /^\d+$/.test(m[3] || '') ? m[3] : '');
    }
    if ((m = /^(?:[GK](\d+) (?:- )?)?(Unit|Chuyên đề) ([\d-]+) - (.+)$/.exec(s))) return ra(dau(m[4]), [m[1] && 'Khối ' + m[1], m[2] + ' ' + m[3]].filter(Boolean).join(' · '), /^\d+$/.test(m[3]) ? m[3] : '');
    return ra(dau(s).replace(/_/g, ' '), '', (/SỐ (\d+)/.exec(s) || [])[1] || '');
  };
})();
