const ID = 'chinh_tu_vi';
const MAX_NHAP = 1e9;
const MAX_KHI_HUYET = 1e12;
const PHAM = ['ha', 'trung', 'thuong', 'hoan_my'];
const TEN_PHAM = { ha: 'Hạ phẩm', trung: 'Trung phẩm', thuong: 'Thượng phẩm', hoan_my: 'Hoàn Mỹ' };
// Tỉ lệ ép tạm thời, chỉ khác null trong lúc nút "Tự đột phá" đang chạy
let epTiLe = null;
let ketQua = '';
// tt.state() chỉ dùng được từ pha ready, còn game có thể tính chỉ số trước đó
let sanSang = false;
// Chỉ bật trong lúc nút "Thu đệ tử ngay" đang chạy, để bỏ qua điều kiện thu đồ đệ
let epThu = false;

// Chỉ số người chơi tự chỉnh, tính theo % so với game (100 = giữ nguyên)
const GOC = { satThuong: 100, phapLuc: 100, uy: 100, linhLucLuot: 100, linhLucMax: 100, phi: 100, tuLuyen: 100, khongHoi: false };
const Ô = [
  ['satThuong', 'Sát thương gây ra (%)'],
  ['phapLuc', 'Pháp lực / lực thể tu (%)'],
  ['uy', 'Uy lực chiêu công pháp (%)'],
  ['linhLucLuot', 'Linh lực hồi mỗi lượt (%)'],
  ['linhLucMax', 'Linh lực tối đa trong trận (%)'],
  ['phi', 'Linh lực tốn khi dùng chiêu (%)'],
  ['tuLuyen', 'Tốc độ tu luyện (%)'],
];
function chiSo(tt) {
  return { ...GOC, ...(sanSang ? tt.state().run?.modData?.[ID]?.cs : null) };
}

(window.tuTienMods ??= []).push({
  id: ID,

  boot(tt, mod) {
    // Bốn cảnh giới trên Hóa Thần. Phải thêm đúng thứ tự từ thấp lên cao
    for (const [id, ten, thoNguyen, tuViMoiTieu, tiLeDotPha, namXungKich, tocDoDiLai, tamDiLai] of [
      ['luyen_hu', 'Luyện Hư', 4000, 30000, 0.04, 20, 40, 600],
      ['hop_the', 'Hợp Thể', 6000, 80000, 0.03, 30, 50, 700],
      ['dai_thua', 'Đại Thừa', 10000, 200000, 0.02, 40, 65, 850],
      ['do_kiep', 'Độ Kiếp', 15000, 500000, 0.01, 50, 80, 1000],
    ])
      mod.addRealm({
        id, ten, thoNguyen, tuViMoiTieu, tiLeDotPha, namXungKich, tocDoDiLai, tamDiLai,
        mocBeQuan: [50, 200, 500, 1000, 2000], cachDi: 'Phá không',
      });
    // Không giới hạn số bằng hữu (game gốc: 5)
    mod.setBalance({ 'social.FRIENDS_MAX': 9999 });
    // Đạo lữ không ghen: luôn chấp nhận
    mod.patch('core/character/family_jealousy', 'rollJealousy', (goc) => (...a) => (mod.options.khong_ghen ? 'accept' : goc(...a)));
    mod.patch('core/character/family_jealousy', 'reactJealousy', (goc) => (...a) => (mod.options.khong_ghen ? undefined : goc(...a)));
    // Khi bấm "Thu đệ tử ngay": bỏ điều kiện, trừ những người game vốn không hiện nút thu
    mod.patch('core/character/disciple', 'takeBlock', (goc) => (...a) => {
      const chan = goc(...a);
      return epThu && !chan?.hidden ? undefined : chan;
    });
    mod.addAction('ket_giao', (ctx, args) => ketGiao(tt, ctx, args));
    mod.addAction('thu_de_tu', (ctx, args) => thuDeTu(tt, ctx, args));
    dangKyNguLinh(tt, mod);
    // Chỉ bản thân / người đã được mở Thiên Môn mới lên được Luyện Hư
    mod.modify('breakthroughBlock', ({ realmFrom, npc, value }) => {
      if (realmFrom < 5 || !sanSang) return value;
      return daMo(tt.state().run, npc) ? value : 'Đường trên Hóa Thần chưa mở (mở trong Mod → Hệ thống nghịch thiên)';
    });
    // Khi bật khoá, tâm ma không tăng thêm
    mod.patch('core/character/stats', 'changeStat', (goc) => (ctx, k, d, ...con) =>
      k === 'tam_ma' && d > 0 && ctx.run?.modData?.[ID]?.khoaTamMa ? 0 : goc(ctx, k, d, ...con));
    mod.addAction('tam_ma', (ctx, args, h) => tamMa(tt, ctx, args, h));
    mod.addAction('khoa_troi', (ctx, args) => khoaTroi(tt, ctx, args));
    mod.addAction('ket_troi', (ctx, args) => ketTroi(tt, ctx, args));
    mod.addAction('dp_npc', (ctx, args, h) => dotPhaNpc(tt, ctx, args, h));
    mod.addAction('ky', (ctx, args, h) => kyBien(tt, ctx, args, h));
    // Trùm và trận đánh khai ngay trong mã, để bản cập nhật qua mạng (chỉ tải core.js) cũng có
    // Máu và sát thương trùm nhân thêm sau khi game dựng xong. Dương Gian = 5 lần Kẻ Che Mặt Nạ
    mod.patch('core/combat/setup', 'taoBenDich', (goc) => (def, ...a) => {
      const u = goc(def, ...a);
      const b = TRUM[def?.id];
      if (u && b) {
        for (const k of ['khiHuyet', 'khiHuyetToiDa', 'khiHuyetThapNhat']) if (typeof u[k] === 'number') u[k] = Math.round(u[k] * b.mau);
        u.ctvDmg = b.st;
        if (b.canhGioi) Object.assign(u, { canhGioi: b.canhGioi, tieuCanhGioi: 3 });
      }
      return u;
    });
    mod.addAction('trieu', (ctx, args) => trieuDinh(tt, ctx, args));
    mod.addAction('qh', (ctx, args) => quanHeNhieu(tt, ctx, args));
    mod.addAction('xam_nhap', (ctx, args, h) => xamNhap(tt, ctx, args, h));
    mod.addContent({
      'enemies/duong_ty.yaml': [{
        id: 'enemy.chinh_tu_vi_duong_ty', ten: 'Quỷ Nhãn Dương Tỷ', loai: 'tu_si', kieu: 'ma', gioi: 'nu', canh_gioi: 5, tieu_canh_gioi: 3,
        he: ['am'], tag: ['chinh_tu_vi_duong_ty'], muc: 'boss', overlord: true, boss_epithet: 'Quỷ Nhãn', dac_tinh: ['hoi_sinh', 'cuong_bao', 'phan_chan'],
        he_so_suc: { khi_huyet: 1.5, sat_thuong: 1.5 }, mo_ta: 'Một Dương Gian của thế giới song song.',
      }],
      'encounters/duong_ty.yaml': [{
        id: 'ev.chinh_tu_vi_duong_ty', kind: 'chien_dau', weight: 0, ten: 'Quỷ Nhãn Dương Tỷ',
        text: 'Nụ cười trên môi nàng tắt hẳn. Con mắt giữa trán mở ra.',
        choices: [{ text: 'Nghênh chiến', effects: [{ combat: 'enemy.chinh_tu_vi_duong_ty', muc: 'boss' }] }],
      }],
      'enemies/duong_gian.yaml': [
        ['enemy.chinh_tu_vi_duong_gian', 'Dương Gian (Khủng Bố Sống Lại)', 'Quỷ Nhãn mở từng tầng quỷ vực. Nửa người nửa quỷ, đánh mãi không ngã.'],
        ['enemy.chinh_tu_vi_duong_gian_2', 'Dương Tiễn', 'Sáu mươi năm sau, Quỷ Đồng sinh ra một người mới: mắt thứ ba vàng rực giữa trán.'],
      ].map(([id, ten, mo_ta]) => ({
        id, ten, mo_ta, loai: 'tu_si', kieu: 'ma', canh_gioi: 5, tieu_canh_gioi: 3, he: ['am'], tag: ['chinh_tu_vi_duong_gian'],
        muc: 'boss', overlord: true, boss_epithet: 'Quỷ Nhãn', dac_tinh: ['hoi_sinh', 'cuong_bao', 'phan_chan'],
        he_so_suc: { khi_huyet: 1.5, sat_thuong: 1.5 },
      })),
      'encounters/duong_gian.yaml': [
        ['ev.chinh_tu_vi_duong_gian', 'enemy.chinh_tu_vi_duong_gian', 'Giữa phế tích, một con mắt đỏ mở ra trên trán người thanh niên. Trời đất tối sầm.'],
        ['ev.chinh_tu_vi_duong_gian_2', 'enemy.chinh_tu_vi_duong_gian_2', 'Dương Tiễn bước ra từ chín tầng quỷ vực, con mắt thứ ba mở trên trán.'],
      ].map(([id, dich, text]) => ({
        id, kind: 'chien_dau', weight: 0, ten: id.endsWith('_2') ? 'Dương Tiễn' : 'Quỷ Nhãn Dương Gian', text,
        choices: [{ text: 'Nghênh chiến', effects: [{ combat: dich, muc: 'boss' }] }],
      })),
      'enemies/ke_mat_na.yaml': [{
        id: 'enemy.chinh_tu_vi_ke_mat_na', ten: 'Kẻ Che Mặt Nạ', loai: 'tu_si', kieu: 'ma', canh_gioi: 5, tieu_canh_gioi: 3,
        he: ['loi', 'am'], tag: ['chinh_tu_vi_mat_na'], muc: 'boss', overlord: true, boss_epithet: 'Thiên Biến',
        dac_tinh: ['hoi_sinh', 'cuong_bao', 'phan_chan'], he_so_suc: { khi_huyet: 1.5, sat_thuong: 1.2 },
        mo_ta: 'Không ai thấy mặt thật của hắn. Chính đạo, ma đạo đều từng chết dưới tay hắn.',
      }],
      'encounters/mat_na.yaml': [{
        id: 'ev.chinh_tu_vi_mat_na', kind: 'chien_dau', weight: 0, ten: 'Kẻ Che Mặt Nạ',
        text: 'Thiên lôi giáng xuống. Kẻ che mặt nạ bước ra từ màn sấm, biến đủ trăm hình.',
        choices: [{ text: 'Nghênh chiến', effects: [{ combat: 'enemy.chinh_tu_vi_ke_mat_na', muc: 'boss' }] }],
      }],
    });
    mod.addAction('mat_na_ru', (ctx, args) => ruDiCung(tt, ctx, args));
    // Mod đồ giám thay npcFace bằng ảnh của nó; bọc thêm một lớp để Dương Tỷ giữ đúng ảnh
    // (lớp của mod nạp sau nằm ngoài cùng, nên mod này cần xếp DƯỚI mod đồ giám)
    try {
      mod.patch('hud/art/combatArt', 'npcFace', (goc) => (...a) => {
        if (a[0] === KHOA_ANH_TY) return ANH_MAT_TY;
        return goc(...a);
      });
    } catch (e) {
      console.warn(e);
    }
    mod.modify('portrait', (x) => {
      const url = anhTrumCua(x);
      return url ?? x.value;
    });
    for (const [ham, viec] of [['talkTo', 'tro_chuyen'], ['giftTo', 'tang']]) {
      try {
        mod.patch('core/character/place_social', ham, (goc) => (ctx, ...a) => {
          const r = goc(ctx, ...a);
          const id = ctx.run?.modData?.[ID]?.ty?.id;
          const n = ctx.run?.npc?.[id];
          if (!r?.ok || !n || r.npcId !== id) return r;
          const cau = LOI_TY[mucTy(n)[0]][viec];
          const dong = cau[CHAT_TY.length % cau.length];
          themChat('nang', dong);
          return { ...r, lines: [dong] };
        });
      } catch (e) {
        console.warn(e);
      }
    }
    mod.addAction('ty_tt', (ctx, args, h) => tuongTacTy(tt, ctx, args, h));
    mod.addAction('mat_na_danh', (ctx, args, h) => danhMatNa(tt, ctx, args, h));
    mod.addAction('mat_na_ket', (ctx, args, h) => ketMatNa(tt, ctx, args, h));
    mod.setBalance({ 'social.ALLY_MAX_REALM_GAP': 10 });
    // Người đã ghim tỉ lệ thì đột phá tự nhiên cũng theo tỉ lệ đó
    mod.patch('core/character/npc_life', 'attemptBreak', (goc) => (ctx, id, n, nam, rng, news, opts) => {
      const p = ctx.run?.modData?.[ID]?.tiLeDP?.[id];
      if (!p || opts?.bonus === 1) return goc(ctx, id, n, nam, rng, news, opts);
      return rng.next() < p / 100 ? goc(ctx, id, n, nam, rng, news, { ...opts, bonus: 1, deathFactor: 0 }) : 'fail';
    });
    mod.addAction('thien_mon', (ctx, args, h) => {
      const daCo = h.data()?.thienMon?.includes('player');
      if (args.mo && mod.options.cay_chay && (!args.id || !daCo)) loi(tt, 'Chế độ cày chay: hãy mở đường qua sự kiện Kẻ Che Mặt Nạ.');
      const data = { ...(h.data() ?? {}) };
      const ds = new Set(data.thienMon ?? []);
      const ai = args.id || 'player';
      if (args.mo) ds.add(ai);
      else ds.delete(ai);
      data.thienMon = [...ds];
      h.setData(data);
    });
    mod.modify('breakthroughChance', ({ value }) => (epTiLe !== null ? epTiLe : mod.options.chac_dot_pha ? 1 : value));
    mod.modify('playerSheet', ({ value }) => {
      if (!sanSang) return value;
      const c = chiSo(tt);
      const v = {
        ...value,
        spellPower: (value.spellPower * c.phapLuc) / 100,
        spiritPerTurn: (value.spiritPerTurn * c.linhLucLuot) / 100,
        spiritMax: (value.spiritMax * c.linhLucMax) / 100,
      };
      if (value.bodyPower !== undefined) v.bodyPower = (value.bodyPower * c.phapLuc) / 100;
      const hp = tt.state().run?.modData?.[ID]?.hp;
      if (hp) v.maxHp = Math.max(1, hp.kieu === 'dat' ? hp.so : value.maxHp + hp.so);
      return v;
    });
    mod.modify('damage', ({ attacker, value }) => (attacker.ma === 'ta' ? (value * chiSo(tt).satThuong) / 100 : value * (attacker.ctvDmg ?? 1)));
    mod.modify('meridians', ({ owner, value }) => {
      if (owner !== 'player') return value;
      const c = chiSo(tt);
      return {
        ...value,
        chieu: value.chieu.map((x) => ({
          ...x,
          uy: (x.uy * c.uy) / 100,
          phi: Math.round((x.phi * c.phi) / 100),
          hoi: c.khongHoi ? 0 : x.hoi,
        })),
      };
    });
    mod.patch('core/character/character', 'tocDoTuLuyen', (goc) => (...a) => (goc(...a) * chiSo(tt).tuLuyen) / 100);
    // Nút Cầu tự có sẵn của game cũng dùng tỉ lệ người chơi đặt
    mod.patch('core/character/family', 'conceiveChance', (goc) => (...a) => {
      const p = sanSang ? tt.state().run?.modData?.[ID]?.cauTu : null;
      return p ? p / 100 : goc(...a);
    });
    mod.addAction('ti_le_cau_tu', (ctx, args, h) => {
      const data = { ...(h.data() ?? {}) };
      if (args.so === null) delete data.cauTu;
      else data.cauTu = tiLeNhap(tt, args.so) * 100;
      h.setData(data);
    });
    mod.addAction('gioi_tinh', (ctx, args, h) => doiGioiTinh(tt, ctx, args, h));
    mod.addAction('nhieu', (ctx, args, h) => lamNhieu(tt, ctx, args, h));
    mod.addAction('lay_do', (ctx, args) => {
      const def = ctx.content.items.get(args.id);
      const n = Math.floor(Number(args.so));
      if (!def) loi(tt, 'Không có vật phẩm này.');
      if (!(n >= 1 && n <= 999)) loi(tt, 'Số lượng từ 1 đến 999.');
      tt.core['index'].giveItem(ctx, args.id, n);
      ketQua = `Đã nhận ${n} × ${def.ten}.`;
    });
    mod.addAction('linh_thach', (ctx, args) => {
      const n = soNhap(tt, args.so);
      tt.core['kernel/effects'].addStones(ctx, n);
      ketQua = `Thiên Đạo nhường bạn ${n.toLocaleString('vi-VN')} linh thạch.`;
    });
    mod.addAction('tho', (ctx, args) => themTho(tt, ctx, args));
    mod.addAction('linh_can', (ctx, args) => datLinhCan(tt, ctx, args));
    mod.addAction('to_long', (ctx, args) => toLong(tt, ctx, args));
    mod.addAction('cau_tu', (ctx, args) => cauTu(tt, ctx, args));
    mod.addAction('hoi_sinh', (ctx, args) => hoiSinh(tt, ctx, args));
    mod.addAction('chi_so', (ctx, args, h) => chinhChiSo(tt, args, h));
    mod.addAction('hao_cam', (ctx, args) => chinhHaoCam(tt, ctx, args));
    mod.addAction('dot_pha', (ctx, args) => tuDotPha(tt, ctx, args));
    mod.addAction('trung_ket', (ctx, args) => tuTrungKet(tt, ctx, args));
    mod.addAction('khi_huyet', (ctx, args, h) => chinhKhiHuyet(tt, ctx, args, h));
    mod.addAction('tang_minh', (ctx, args) => tangMinh(tt, ctx, args));
    mod.addAction('tang_npc', (ctx, args) => tangNpc(tt, ctx, args));
  },

  ready(tt, mod) {
    mod.ui.addSlot('npcCard', {
      id: 'loi_duong_ty',
      title: 'Nói chuyện với Dương Tỷ',
      mount(el, tt, npcId) {
        const run = tt.state().run;
        if (!run?.npc?.[npcId] || npcId !== run.modData?.[ID]?.ty?.id) return;
        const css = document.createElement('style');
        css.textContent = CSS_CHAT;
        const goc = document.createElement('div');
        goc.className = 'ctv ctv-trong-the';
        goc.append(khungChatTy(tt));
        el.append(css, goc);
      },
    });
    khoiDongThem(tt, mod);
    nutNoi(tt);
    sanSang = true;
    // Ghen cũng không trừ hảo cảm
    if (mod.options.khong_ghen) Object.assign(tt.core['balance/family'].JEALOUSY_AFFINITY, { accept: 0, anger: 0, leave: 0 });
    // Game nhớ kết quả kinh mạch, nên phải báo tính lại mỗi khi chỉ số đổi (kể cả khi nạp save khác)
    let nho = '';
    const lamMoi = () => {
      const moi = JSON.stringify(chiSo(tt));
      if (moi === nho) return;
      nho = moi;
      tt.core['kernel/modHooks'].bumpModEpoch();
    };
    lamMoi();
    tt.subscribe(lamMoi);
    mod.ui.addPanel({ id: 'bang', title: 'Hệ thống nghịch thiên', mount: (el) => veBang(el, tt) });
    // Nút nhanh ngay trên thẻ nhân vật (Nhân mạch / Người ở đây)
    mod.ui.addSlot('npcCard', {
      id: 'nhanh',
      title: 'Hệ thống nghịch thiên',
      mount(el, tt, npcId) {
        theoDoiNgonNgu(el, tt);
        el.append(
          tt.ui.kit.button({ text: 'Lên 1 tầng', kind: 'flat', size: 'sm', onClick: () => goi(tt, 'tang_npc', { id: npcId, kieu: 'tang' }) }),
          tt.ui.kit.button({ text: 'Mở đường trên Hóa Thần', kind: 'flat', size: 'sm', onClick: () => moCong(tt, npcId, true) }),
          tt.ui.kit.button({ text: 'Đột phá', kind: 'flat', size: 'sm', onClick: () => goi(tt, 'tang_npc', { id: npcId, kieu: 'dot_pha' }) }),
          tt.ui.kit.button({ text: 'Kết giao ngay', kind: 'flat', size: 'sm', onClick: () => lamQuanHe(tt, 'ket_giao', npcId) }),
          tt.ui.kit.button({ text: 'Thu đệ tử ngay', kind: 'flat', size: 'sm', onClick: () => lamQuanHe(tt, 'thu_de_tu', npcId) }),
        );
      },
    });
  },
});

function daMo(run, id) {
  return !!run?.modData?.[ID]?.thienMon?.includes(id || 'player');
}

// Các nút đột phá của mod cũng phải qua Thiên Môn
function quaThienMon(tt, ctx, canhGioi, id) {
  if (canhGioi >= 5 && !daMo(ctx.run, id)) loi(tt, 'Hãy mở đường trên Hóa Thần trước.');
}

function loi(tt, chu) {
  throw new (tt.core['kernel/context'].LoiNguoiChoi)(dich(chu));
}

function soNhap(tt, v) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n <= 0 || n > MAX_NHAP) loi(tt, 'Hãy nhập số từ 1 đến 1.000.000.000.');
  return n;
}

function tangMinh(tt, ctx, { kieu, so }) {
  const nv = ctx.run.nhanVat;
  const c = tt.core['character/character'];
  const { tuViCan } = tt.core['kernel/realms'];
  const motTang = () => {
    const thieu = tuViCan(nv.canhGioi, nv.tieuCanhGioi) - nv.tuVi;
    if (thieu > 0) c.addTuVi(ctx, thieu);
    c.addBottleneckDirect(ctx, 1);
  };
  if (kieu === 'so') c.addTuVi(ctx, soNhap(tt, so));
  else if (kieu === 'tang') motTang();
  else if (kieu === 'dinh') {
    // Lặp đến khi không lên được nữa (đỉnh của đại cảnh giới, hoặc bị chướng cản)
    for (let i = 0; i < 20; i++) {
      const truoc = `${nv.tieuCanhGioi}|${nv.tuVi}|${nv.binhCanh}`;
      motTang();
      if (truoc === `${nv.tieuCanhGioi}|${nv.tuVi}|${nv.binhCanh}`) break;
    }
  }
}

function tiLeNhap(tt, v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1 || n > 100) loi(tt, 'Tỉ lệ phải từ 1% đến 100%.');
  return n / 100;
}

// Đổi phẩm chất cảnh giới đang ở (chỉ từ Trúc Cơ)
function datPham(tt, ctx, pham) {
  const d = tt.core['progress/dot_pha'];
  if (d.phamDotPha(ctx.run.nhanVat) !== pham) tt.core['progress/grade'].changeGrade(ctx, pham, 'trung_ket', 0);
}

function tuDotPha(tt, ctx, { tiLe, pham, thua }) {
  const p = tiLeNhap(tt, tiLe);
  const nv = ctx.run.nhanVat;
  const R = tt.core['kernel/realms'];
  const d = tt.core['progress/dot_pha'];
  const cu = nv.canhGioi;
  if (cu >= R.CANH_GIOI_MAX) loi(tt, 'Bạn đã ở cảnh giới cao nhất.');
  quaThienMon(tt, ctx, cu);
  const thanh = ctx.rng.next() < p;
  if (!thanh && thua !== 'game') {
    ketQua = 'Đột phá thất bại. Không mất gì, có thể thử lại.';
    return;
  }
  tangMinh(tt, ctx, { kieu: 'dinh' });
  // Đã quay tỉ lệ ở trên, nên ép game ra đúng kết quả đó
  epTiLe = thanh ? 1 : 0;
  let kq;
  try {
    kq = d.resolveBreakthrough(ctx, { dan: [], thieuDot: 0 });
  } finally {
    epTiLe = null;
  }
  if (nv.canhGioi > cu) {
    if (pham && nv.canhGioi >= 2) datPham(tt, ctx, pham);
    const ten = nv.canhGioi >= 2 ? ` · ${TEN_PHAM[d.phamDotPha(nv)]}` : '';
    ketQua = `Đột phá thành công: ${R.tenCanhGioi(nv.canhGioi, nv.tieuCanhGioi)}${ten}`;
  } else ketQua = kq === 'chet' ? 'Đột phá thất bại, thân tử đạo tiêu.' : 'Đột phá thất bại (chịu hậu quả theo game).';
}

function tuTrungKet(tt, ctx, { tiLe, pham }) {
  const p = tiLeNhap(tt, tiLe);
  const nv = ctx.run.nhanVat;
  const d = tt.core['progress/dot_pha'];
  if (nv.canhGioi < 2) loi(tt, 'Phải từ Trúc Cơ trở lên mới trùng kết được.');
  const cu = d.phamDotPha(nv);
  if (ctx.rng.next() >= p) {
    ketQua = `Trùng kết thất bại. Vẫn là ${TEN_PHAM[cu]}, không mất gì.`;
    return;
  }
  const i = PHAM.indexOf(cu);
  const moi = pham === 'len' ? PHAM[Math.min(i + 1, PHAM.length - 1)] : pham === 'giu' ? cu : pham;
  datPham(tt, ctx, moi);
  ketQua = `Trùng kết thành công: ${TEN_PHAM[cu]} → ${TEN_PHAM[moi]}`;
}

function chinhKhiHuyet(tt, ctx, { kieu, so }, h) {
  const data = { ...(h.data() ?? {}) };
  if (kieu === 'bo') delete data.hp;
  else {
    const n = Math.floor(Number(so));
    if (!Number.isFinite(n) || n < 1 || n > MAX_KHI_HUYET) loi(tt, 'Hãy nhập khí huyết từ 1 đến 1.000.000.000.000.');
    // "cong" cộng dồn với phần đã cộng trước đó
    const cu = kieu === 'cong' && data.hp?.kieu === 'cong' ? data.hp.so : 0;
    if (kieu === 'cong' && data.hp?.kieu === 'dat') data.hp = { kieu: 'dat', so: data.hp.so + n };
    else data.hp = { kieu, so: cu + n };
  }
  h.setData(data);
}

function chinhChiSo(tt, { cs }, h) {
  const data = { ...(h.data() ?? {}) };
  if (!cs) delete data.cs;
  else {
    const moi = { khongHoi: !!cs.khongHoi };
    for (const [k, ten] of Ô) {
      const n = Number(cs[k]);
      if (cs[k] === '' || !Number.isFinite(n) || n < 0 || n > 1e6) loi(tt, `${ten}: hãy nhập từ 0 đến 1.000.000.`);
      moi[k] = n;
    }
    data.cs = moi;
  }
  h.setData(data);
}

function chinhHaoCam(tt, ctx, { id, kieu, so }) {
  const n = ctx.run.npc[id];
  if (!n) loi(tt, 'Không tìm thấy người này.');
  const x = Math.floor(Number(so));
  if (so === '' || !Number.isFinite(x)) loi(tt, 'Hãy nhập số hảo cảm.');
  const moi = kieu === 'cong' ? n.haoCam + x : kieu === 'tru' ? n.haoCam - x : x;
  n.haoCam = Math.max(-100, Math.min(100, moi));
}

function dotPhaNpc(tt, ctx, { ids, tiLe, ghim, boGhim }, h) {
  const R = tt.core['kernel/realms'];
  const data = { ...(h.data() ?? {}) };
  const bang = { ...(data.tiLeDP ?? {}) };
  if (boGhim) {
    for (const id of ids) delete bang[id];
    ketQua = 'Đã bỏ ghim tỉ lệ.';
  } else {
    const p = tiLeNhap(tt, tiLe); // 0..1
    if (ghim) {
      for (const id of ids) bang[id] = p * 100;
      ketQua = `Đã ghim ${Math.round(p * 100)}% cho ${ids.length} người.`;
    } else {
      let len = 0;
      let truot = 0;
      let bo = 0;
      for (const id of ids) {
        const n = ctx.run.npc[id];
        if (!n?.song || n.canhGioi >= R.CANH_GIOI_MAX || (n.canhGioi === 5 && !daMo(ctx.run, id))) bo++;
        else if (ctx.rng.next() < p) {
          tangNpc(tt, ctx, { id, kieu: 'dot_pha' });
          len++;
        } else truot++;
      }
      ketQua = `Thành công ${len}, thất bại ${truot}${bo ? `, bỏ qua ${bo} (đã mất, tột đỉnh hoặc chưa mở đường)` : ''}.`;
    }
  }
  if (ghim || boGhim) {
    data.tiLeDP = bang;
    h.setData(data);
  }
}

// ——— Sự kiện 150 năm: Kẻ Che Mặt Nạ ———
const CHU_KY = 150;
const LUA_CHON = [
  ['lien_thu', 'Liên thủ chính đạo vây sát', 'Tỉ lệ cao hơn đơn đấu 20%. Bại thì tổn tu vi.', 20],
  ['ma_dao', 'Theo ma đạo, thừa loạn hạ thủ', 'Tỉ lệ cao nhất, linh thạch nhiều, nhưng tâm ma tăng.', 30],
  ['don_dau', 'Một mình nghênh chiến', 'Khó nhất. Thắng được thưởng gấp bội.', 0],
  ['ngo_loi', 'Không giết, ngồi ngộ thiên lôi', 'Không giao chiến, không tổn thương. Ngộ được thì vẫn mở đường.', null],
];
function tiLeKy(nv, cong) {
  if (cong === null) return nv.canhGioi >= 5 ? 35 : 0;
  const goc = [1, 2, 4, 8, 16, 35][nv.canhGioi] ?? 70;
  return Math.min(95, goc + cong);
}
const duDieuKien = (tt, nv) => nv.canhGioi === 5 && nv.tieuCanhGioi >= tt.core['kernel/realms'].TIEU_CANH_GIOI.length - 1;

function kyBien(tt, ctx, { chon, thu }, h) {
  const data = { ...(h.data() ?? {}) };
  const nam = ctx.run.nam;
  if (chon === 'dat_moc') {
    if (data.chuKy !== CHU_KY) data.kyMoc = nam + CHU_KY;
    data.chuKy = CHU_KY;
    return h.setData(data);
  }
  if (!thu && !(nam >= data.kyMoc)) loi(tt, 'Chưa tới kỳ biến.');
  data.kyMoc = nam + CHU_KY;
  const muc = LUA_CHON.find((x) => x[0] === chon);
  if (muc) {
    const nv = ctx.run.nhanVat;
    const du = duDieuKien(tt, nv);
    const thang = ctx.rng.next() * 100 < tiLeKy(nv, muc[3]);
    const da = data.thienMon?.includes('player');
    const dong = [];
    if (thang) {
      if (du && !da) {
        data.thienMon = [...(data.thienMon ?? []), 'player'];
        dong.push('Thiên Môn rung chuyển. Đường trên Hóa Thần đã mở!');
      } else if (!da) dong.push('Bạn chiếm được thế thượng phong, nhưng chưa tới Hóa Thần viên mãn nên không giữ được đạo vận mở đường.');
      if (chon !== 'ngo_loi') {
        const thuong = (chon === 'don_dau' ? 50000 : chon === 'ma_dao' ? 30000 : 15000);
        tt.core['kernel/effects'].addStones(ctx, thuong);
        dong.unshift(`Kẻ che mặt nạ hóa thành trăm hình rồi tan vỡ. Bạn nhận ${thuong.toLocaleString('vi-VN')} linh thạch.`);
      }
    } else if (chon === 'ngo_loi') dong.push('Cột lôi tắt dần, bạn chưa ngộ ra. Hẹn 150 năm sau.');
    else {
      nv.tuVi = Math.floor(nv.tuVi * 0.7);
      dong.push('Kẻ che mặt nạ quá mạnh. Bạn trọng thương, mất 30% tu vi của tầng hiện tại.');
    }
    if (chon === 'ma_dao') {
      nv.chiSo.tam_ma += 10;
      dong.push('Tay nhuốm máu, tâm ma +10.');
    }
    ketQua = dong.join('\n');
  } else ketQua = 'Bạn đóng cửa không ra. Kỳ biến trôi qua.';
  h.setData(data);
}

// Tiếng rồng tổng hợp bằng WebAudio (không cần file âm thanh)
function tiengRong() {
  try {
    const a = new (window.AudioContext ?? window.webkitAudioContext)();
    const t = a.currentTime;
    for (const f of [70, 105, 141]) {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 2.4, t + 0.6);
      o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 2.4);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + 2.6);
    }
    setTimeout(() => a.close(), 3000);
  } catch {}
}

function hop(tieuDe, css = '') {
  const nen = document.createElement('div');
  nen.style.cssText = 'position:fixed;inset:0;z-index:10002;display:flex;align-items:center;justify-content:center;background:#000c;padding:12px';
  const h = document.createElement('div');
  h.style.cssText = `width:min(100%,440px);max-height:92vh;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:14px;background:#17121f;color:#f3ecff;border:2px solid #c9a24a;font:15px/1.6 system-ui,sans-serif;${css}`;
  const t = document.createElement('strong');
  t.style.fontSize = '18px';
  t.textContent = tieuDe;
  h.append(t);
  nen.append(h);
  document.body.append(nen);
  const chu = (x) => h.append(Object.assign(document.createElement('div'), { textContent: x, style: 'white-space:pre-line' }));
  const nut = (x, fn) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: x, onclick: fn });
    b.style.cssText = 'text-align:left;padding:10px 12px;border-radius:9px;border:1px solid #c9a24a;background:#2a2140;color:inherit;font:inherit;cursor:pointer;white-space:pre-line';
    h.append(b);
    return b;
  };
  return { h, chu, nut, dong: () => nen.remove() };
}

function moKyBien(tt, thu) {
  if (document.getElementById('ctv-ky')) return;
  const nv = tt.state().run?.nhanVat;
  if (!nv) return;
  const k = hop('⚡ Kỳ biến: Kẻ Che Mặt Nạ');
  k.h.id = 'ctv-ky';
  k.h.style.background = 'linear-gradient(90deg,#17121f 40%,#4b3b85 50%,#17121f 60%)';
  k.chu('Chính đạo và ma đạo hỗn chiến khắp nơi. Một cột thiên lôi giáng xuống, tiếng rồng vang trời.\nKẻ che mặt nạ hiện thân, biến đủ hình thái, tàn sát sinh linh. Tu vi: Hóa Thần viên mãn, sức mạnh vượt xa đồng cấp.');
  if (!duDieuKien(tt, nv)) k.chu('⚠ Bạn chưa đạt Hóa Thần viên mãn: tham gia được nhưng chưa thể mở đường.');
  const chon = (id) => {
    ketQua = '';
    tt.game.modAction(ID, 'ky', { chon: id, thu });
    k.dong();
    if (!ketQua) return;
    const r = hop('Kết cục');
    r.chu(ketQua);
    r.nut('Tiếp tục', r.dong);
  };
  k.nut(`Nghênh chiến (trận thật) — ước lượng ${uocLuong(tt, tt.state().run)}%\nRủ người đi cùng ở Thêm → Đánh boss. Bại trận có thể mất mạng.`, () => {
    // Đặt lại mốc rồi mới mở trận
    tt.game.modAction(ID, 'ky', { chon: 'tranh', thu });
    k.dong();
    moTranMatNa(tt);
  });
  const ngo = LUA_CHON.find((x) => x[0] === 'ngo_loi');
  k.nut(`${ngo[1]} — ${tiLeKy(nv, ngo[3])}%\n${ngo[2]}`, () => chon('ngo_loi'));
  k.nut('Bế quan tránh họa (bỏ qua kỳ này)', () => chon('tranh'));
  tiengRong();
}

// ——— Cập nhật và hướng dẫn ———
// [nhóm, câu hỏi, các bước, lưu ý]
const GUIDE = [
  ['Bắt đầu', 'Mở và sắp xếp bảng', ['Bấm nút ☯ để mở.', 'Kéo nút ☯ hoặc thanh tiêu đề đến chỗ bạn muốn.', 'Dùng − và + để đổi cỡ, bấm số % để về 100%.']],
  ['Bắt đầu', 'Cài bản mới an toàn', ['Xuất bản lưu trong game.', 'Vào màn Mod, gỡ bản cũ nếu thấy hai bản.', 'Cài file zip mới rồi tải lại trang.']],
  ['Tu luyện', 'Lên Luyện Hư và cao hơn', ['Nhân mạch → Từng người → chọn Bản thân → Mở đường trên Hóa Thần.', 'Bản thân → Tu luyện → Tự đột phá, đặt tỉ lệ rồi bấm Đột phá ngay.'], 'Mỗi lần đột phá lên một đại cảnh giới: Luyện Hư, Hợp Thể, Đại Thừa, Độ Kiếp.'],
  ['Tu luyện', 'Cày chay và Kẻ Che Mặt Nạ', ['Bật Chế độ cày chay ở màn Mod, tải lại game.', 'Tu đến Hóa Thần viên mãn.', 'Rủ 2 người ở Thêm → Đánh boss, rồi khiêu chiến hoặc chờ kỳ biến mỗi 150 năm.', 'Thắng hoặc ngộ thành công thì đường mở.'], 'Ngộ thiên lôi không cần giết và không bị thương.'],
  ['Người khác', 'Đột phá cho một người', ['Nhân mạch → Từng người → chọn người.', 'Mở nhóm Tỉ lệ đột phá, nhập %.', 'Bấm Đột phá theo %, hoặc Ghim % để áp cho lần họ tự đột phá.'], 'Người ở Hóa Thần cần được mở đường trước. Muốn hết ghim thì bấm Bỏ ghim.'],
  ['Người khác', 'Làm cho cả nhóm', ['Nhân mạch → Nhiều người.', 'Chọn nhóm (Con, Đệ tử…), bấm Chọn hết hoặc tick từng người.', 'Bấm việc muốn làm.']],
  ['Người khác', 'Tỏ lòng và cầu tự', ['Từng người → chọn người → Tình duyên, cầu tự, giới tính.', 'Đặt tỉ lệ rồi bấm Tỏ lòng ngay.', 'Đã là đạo lữ thì bấm Cầu tự ngay.'], 'Cả hai phải đủ 18 tuổi.'],
  ['Người khác', 'Hồi sinh', ['Nhân mạch → Hồi sinh.', 'Tìm người, bấm Xem thêm nếu muốn xem chi tiết.', 'Bấm Hồi sinh.'], 'Người bị game xóa hẳn dữ liệu sẽ không có trong danh sách.'],
  ['Khác', 'Ngự linh và lò ấp', ['Mở mục Ngự linh.', 'Vào Ấp mới, chọn loại và giống.', 'Bấm Ấp ngay, hoặc Ấp thường rồi quay lại nhận khi đủ giờ.']],
  ['Khác', 'Lấy vật phẩm', ['Tài vật → Vật phẩm.', 'Bấm bậc hoặc gõ tên, bấm tên món để xem cách dùng.', 'Nhập số lượng rồi bấm Lấy.']],
  ['Gặp sự cố', 'Không đột phá được lên Luyện Hư', ['Kiểm tra đã mở đường cho đúng người chưa.', 'Bật cày chay thì phải mở qua sự kiện.']],
  ['Gặp sự cố', 'Nút ☯ biến mất', ['Kiểm tra mod còn bật trong màn Mod.', 'Tải lại trang.']],
  ['Gặp sự cố', 'Game báo lỗi mod', ['Ở màn Mod, mở Nhật ký mod.', 'Chụp ảnh, ghi rõ vừa bấm gì, gửi người làm mod.']],
];

const MOI = ['Triều đình dùng đúng hoàng tộc, triều thần và quốc sử của game', 'Nhân mạch có danh sách Quen biết, lọc Bằng hữu và chỉnh hảo cảm'];

function veHuongDan(tt) {
  const k = document.createElement('div');
  k.className = 'ctv-page';
  const cn = globalThis.nghichThienCapNhat;
  const the = (tieuDe, ...con) => {
    const d = document.createElement('details');
    d.className = 'ctv-card';
    d.append(Object.assign(document.createElement('summary'), { textContent: tieuDe }), ...con);
    k.append(d);
    return d;
  };
  const chu = (t) => Object.assign(document.createElement('div'), { textContent: t, style: 'white-space:pre-line' });
  const tim = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'Bạn muốn làm gì? Ví dụ: luyện hư, hồi sinh…' });
  tim.style.cssText = 'width:100%;box-sizing:border-box;padding:9px 10px;font:inherit;color:#222;background:#fff';
  const ds = document.createElement('div');
  ds.className = 'ctv-page';
  const veDs = () => {
    const tu = boDau(tim.value.trim());
    let nhom = '';
    const con = [];
    for (const [n, hoi, buoc, luuY] of GUIDE) {
      if (tu && !boDau(`${n} ${hoi} ${buoc.join(' ')} ${luuY ?? ''}`).includes(tu)) continue;
      if (n !== nhom) con.push(Object.assign(document.createElement('strong'), { textContent: (nhom = n) }));
      const d = document.createElement('details');
      d.className = 'ctv-card';
      d.open = !!tu;
      const ol = document.createElement('ol');
      ol.style.cssText = 'margin:0;padding-left:20px;line-height:1.7';
      ol.append(...buoc.map((b) => Object.assign(document.createElement('li'), { textContent: b })));
      d.append(Object.assign(document.createElement('summary'), { textContent: hoi }), ol);
      if (luuY) d.append(chu(`💡 ${luuY}`));
      con.push(d);
    }
    ds.replaceChildren(...con);
    if (!con.length) ds.textContent = 'Không thấy mục phù hợp. Thử từ ngắn hơn.';
  };
  tim.oninput = veDs;
  veDs();
  k.append(tim, ds);

  const tin = chu(cn ? `Đang chạy bản ${cn.dang} (file zip: ${cn.goc}). ${cn.loi}` : 'Không rõ phiên bản.');
  const o = the('Cập nhật mod', tin);
  o.open = true;
  const nut = (text, onClick) => o.append(tt.ui.kit.button({ text, kind: 'flat', onClick }));
  if (cn?.kho) {
    nut('Kiểm tra cập nhật', () => hoiCapNhat(tt, true));
    if (cn.truoc) nut('Quay về bản trước', () => cn.veTruoc());
    if (cn.dang !== cn.goc) nut('Quay về bản trong file zip', () => cn.veZip());
  } else o.append(chu('Bản này chưa gắn kho cập nhật. Có bản mới thì cài file zip mới; muốn về bản cũ thì cài lại file zip cũ.'));
  the('Thử kỳ biến', tt.ui.kit.button({ text: 'Gọi Kẻ Che Mặt Nạ ngay', kind: 'flat', onClick: () => (tuyChon.cay_chay ? tt.ui.toast('Chế độ cày chay: hãy chờ đủ 150 năm.') : moKyBien(tt, true)) }));
  return k;
}

async function hoiCapNhat(tt, baoCa) {
  const cn = globalThis.nghichThienCapNhat;
  try {
    const m = await cn?.kiem();
    if (!m) return void (baoCa && tt.ui.toast('Đang là bản mới nhất.'));
    const k = hop(`🔔 Có bản mới ${m.version}`);
    k.chu([m.notes].flat().filter(Boolean).join('\n'));
    k.nut('Cập nhật và tải lại game', () => cn.dung(m));
    k.nut('Để sau', k.dong);
  } catch {
    if (baoCa) tt.ui.toast('Không kết nối được kho cập nhật.');
  }
}

let tuyChon = {};
function khoiDongThem(tt, mod) {
  tuyChon = mod.options;
  let daHoi = false;
  const xet = () => {
    const run = tt.state().run;
    if (!run || mod.options.su_kien === false) return;
    const moc = run.modData?.[ID]?.kyMoc;
    if (xetXamNhap(tt, run)) return;
    if (moc === undefined || run.modData?.[ID]?.chuKy !== CHU_KY) tt.game.modAction(ID, 'ky', { chon: 'dat_moc' });
    else if (run.nam >= moc && !daHoi) {
      daHoi = true;
      moKyBien(tt, false);
    } else if (run.nam < moc) daHoi = false;
  };
  setInterval(xet, 2000);
  ganAnhTrum(tt);
  tt.on?.('combatEnd', ({ result }) => {
    if (!tt.state().run?.modData?.[ID]?.dangDau) return;
    setTimeout(() => {
      ketQua = '';
      tt.game.modAction(ID, 'mat_na_ket', { result });
      if (!ketQua) return;
      const r = hop('Kết cục');
      r.chu(dich(ketQua));
      r.nut(dich('Tiếp tục'), r.dong);
    }, 0);
  });
  // Báo cho người dùng biết mod vừa được cập nhật
  const ban = globalThis.nghichThienCapNhat?.dang ?? '5.0.0';
  const dauBan = `${ban}|${MOI.join()}`;
  if (nho.doc('ban_da_xem', '') !== dauBan) {
    const k = hop(`🎉 Đã cập nhật: bản ${ban}`);
    k.chu(MOI.map((x) => `• ${x}`).join('\n'));
    k.nut('Đã hiểu', () => {
      nho.ghi('ban_da_xem', dauBan);
      k.dong();
    });
  }
  hoiCapNhat(tt, false);
}

// ——— Xâm nhập: cánh cổng lạ → diệt tông → Dương Gian → trở lại sau 60 năm ———
const TRUM = {
  'enemy.chinh_tu_vi_duong_ty': { mau: 75, st: 50 },
  'enemy.chinh_tu_vi_ke_mat_na': { mau: 3, st: 2 },
  'enemy.chinh_tu_vi_duong_gian': { mau: 15, st: 10 },
  'enemy.chinh_tu_vi_duong_gian_2': { mau: 25, st: 15, canhGioi: 9 },
};
const ANH_TRUM = {
  'enemy.chinh_tu_vi_duong_ty': 'data:image/webp;base64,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',
  'enemy.chinh_tu_vi_duong_gian': 'data:image/webp;base64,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',
  'enemy.chinh_tu_vi_duong_gian_2': 'data:image/webp;base64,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',
};
const ANH_MAT_TY = 'data:image/webp;base64,UklGRlJOAABXRUJQVlA4IEZOAAAQAAGdASpAAUABPkkejESioaEUuccIKASEs4Q5KMcuWess0Op4P5kNqrB5xfsPB/8j+p/0P9+/cj/H/Ih+H5G/Xv6z/w+gv8r/A/6j/Bfu1/iv3m+5f+D/3/E/5v/6PqF/lf9Y/2H9+/dTh+bjf9T1C/AH/J/zXkK/7npj+r/5L/s/c39gv89/rP+3/OL9//sn/qeMr6h7BH9R/yn/Y/0v5mfTB/ff+j/X/7z92vev9Q/+T/Nf6b9rfsS/o39t/4/+K/Kb57va36Tn7npsUHqcVFv+PUUA5fMk6sDGtO1Kw8W/P/Z4UmImQ9Z4C7eo5eSMDt7JXuo/DGmlP/4uWsTN4SU1oyBtaFkP8Hj+lG2pL/nobKIi+TrnbOUCcvuBUuTX9rkJ3M52juKhlDRMLNNf5tK7E5DpyVZqZg5mmyw/2aq/xnYW+PNeg+Wv8kgUZyCZeFagEINVxKTaVx1rIODZIEt8k2NrmRpshuPj9r2xAbwcgyrjnu+OTwlOtGvkdV9POy5x8HfekLxjGKoR/VEPmNAk7cNC6VbAjZWFFisetys0I/cpdyZlgoTFkHHYdWL0SuV/Tpb01FmPEmD48uBslyeAOivegjGcyHaxOIv0xNlsYj5xt/uzTf8AR3Fryb6EVDdJecwBC0pN2LIXVtWo660CrNJ88BUVA/IsZcE/ldA1NVDemoBjml9vKl6H27RrLnUYL70afWyxNppZ0nVGYp7UGpDvWmU2VPLJmCQoahOVxojyFJdPgFdDCoT1UiFjdk8LFWOWbt00XDDI2XJxDBW6i9qDEMw+Qrpg6dI8gIdr6hnpImf6M3rj0CxqplkUDhdibBcPdMTEnVRxJx2kv2tkL+DuFerLZ3pc/Rx7MztJu52zA9ZHj/FIVOn4ifZNxkwJtBx3VDgINRmla9WA366+3DBMxO9ZX1dhEBtTazmRZVKrgObmJ+n3mOVOSTqHgSbhkOolQg+WLH1AteTsKaI/d7Cc3nQmR6bHjbAAgPGmerWQUbVE8DY9HY9rHHAAzjJwf7rI5maoD6B+FOVYjjXzyWQCRJ29hy7zPQJttXt6iV7lsxHI8kkVMK8nz0LZzMszjiVXrUwku2NwiAxEPXZU6XSM/lz3D/7BQors2wn9ZCnxN2ZBPkX6wtBP0aHwWizYSa2hrKB6zbEEZqHTdml3AAqZN4gkwc2UNLwc2mDL/Cc1o/58C8C1nXdioaaMU6O1VBU63wJ4adcjtLV2/fA7cDTdeykaOfuc1S0RiI/6XVmSH68FKx0G57TSqCA8TF54UEa0DoLDd3BXXQpWWzcMIDhONK1FOvvwZygqutPGYArXoqjuXbvZe2bSXwSGJW3erS7rEnlJfC3/OPBo3uhffsu2rNeVspfO7tU2X0opTgButtE1XOIbUXvbg6eEq7aUpe6VzayWLN8hvh5ri4urDInKuFCO4XNu2toVgKWRiq6RcwZBO4vW9fverGIclJ9V8bXQfz6yKk39fxGRdekhH1e3k6O9anFlqXRiFl6qN9Z9o/sgWtx0o1hVorPpyrdCIF4XGuDs0MZrj0IN2ugG10ieTOaTntMeQRyU7ABmi5RsL4KcVwIojKQjVMZJCDr9XSi5znVc/jId3IqV26NA0373jPrt4bFwSCpLfpvHDiGEz6Fd4bxa+/0/G0zWnaZiiuHNeDA96wxp6GBgEulhMrGeRGejfqxtnzjaP6CuID2sW4LakMyNMT54CKozYeBecB/1fjh06NYPemNxhTe+7+UekW3tUTWcgLNOtNRH8U/Y7HaArxbjiFQ46ltJyvgatDHXOexvB1S2rGE0VOWX7PBUbvD99k3hUglSHSSY5JSQvEtVV751R2BtKDkhbCvaFh9EGeDeKexIC83i02ZskDFdi6aJD6cemB9+2+pZEr9qovQOoHyF34bIL/pzX4T/TJSi3/rbCLh/m/7D/kDHjYvmll85rPZQPUuWNFXiZoi4+1NUK95Wv1c9bn7nMMBttoXu+97UtBlF08++3/yvrmWqwl8Djli+sogaqvxWVRLlENax68QwJDsHEY89v+v2+vx0F5qiiIaYVh6l1qy3NmGR4H+H1X9w6yLtCxA5axphqsX7JYOat1ZnKKFaFf0O+RyKntpyGDAAfHu5wRD+v3L23NOkjenAFnFeFWQMpKAQ3EFLXUenqX0Sbxfrmkksk3In3ktHDkinUIIfLqV0ieYVt5fTXpOSH7hspj5eIS3DXovNdNbbqAqFPJ0cs8DO5WOxxVmLaur94pds5i+5WTJhZ9awJ9ongb0mdJ6GUQtwctAJuWoA/pKrtDF3sbt6n5lB8ipFF5wSdchKmOEr8eiL/wOqAesPJyWGTidlCLpZZ9StHzuGpFRnxwsN0FUk54O71OXh7pqKXd3s3TqwVUeiFoV/CtUunyQLlbWNkT9dFoGN5CsJn6moos+7eR5XJ+q+iQx8hlvXdOeaRyzsjS1jUF8ngR6wvDYRkIGGkES4YQubMzxrT7LRVAGlCpE4lWNi4Ku3sb8EaPfEjuFNUgsw/YFCPUo2aDHRrk3JirEDO6l0+ZCHBNMo4/x6KGmIoHgPdVcmL8Q1xVpXEJK2RDrDK2VkL4s8v6p8a+tJGFkR2SyHeMMDePAxlf8FkpoRAcUlyoNsDA0qYPDDdJAarF5AlH3o6gTjQ3APKXHrRdI7d1ueEykg86537vfcfa2susbu5swzkbAwubD6wNN7fcK+9tqbSulb6+10K0nC/Wy9YuIBAAD+60egGLWQfKWa7R1S04cbF5zJD0NbqkS0ZV5GnujUgTQ+EcrcFrM6OX3pimQP2s71vZNRvVLbHD6dRcT0XGK5tnFmowSF7JtKbSaaRZbIsZU1VwPvxKStfov1gTZVcgk+DMUOUqzPqUWyDs88UNHW/nz0dICVemsSwQZCZ+pLIvKC8LLuEqvpaRCmdxEdZe6HDFvisBruyOogx1D/5U+UQ8Du83Z/7rRoq3rwZn/CBkXo+qV7QMuCyNBdHR4arwy+W9Y3Ghr+8QJjDDz0BW/G8D8V4kK4+3lv6Fhc6ST+rI5/t8fb8Q9g16xmN7Q8SYfKWJbXO5rGvd7ckHdrTHpCgG71yPdpyY3pXjs1iUTnPwNgzNbpdLIsBoD4T7JymNl/IqLH2JS+QG0lA4FaMaYkGdUJbFwWrO8VA5RUcdjibyRIkYsJkkUEdB2MGewsafW+/16tcJOLMuE67elsF+tjGy6Lm0NV03WJQurI5SvxDOISYvEPrgVMW6l9ib04tKANFoEl8ak0ECQ+aKfxXzGhiTN0nFti56tp3WtQtM4YQ15hI0OPM5w8hRMJgh5J8TeCEknn3G1msttQ9dWZGizH2o/10A/9yfe/3vCoi2ZHcwWYvvUIG2ZitiVor/Xqu1qaK95qgHZAbqKNu1f0CRd07Fvyjanf7eV7+fROILTBkQYs7QaQCfnuTcUzBdXPsyv6jX9YMGjCiv32NQWpFwGLWOUVjCOBFxL/pwC/cez98RYeoTnK7llI0kECtdsmUmly1K/nAfnlhE5rRcgOVAJOPUG1y4FYIOjto1KbQv9rrR3ktn5wmSM09yQfuv5Cc6T3/QoTjNKqxs4jARrKSGTf4haGTUcAEVIrzDDNrR7EyQnwhuIFzQrkBrtgNUyyKs8FEo3rXkAZ34s0UlZAiLrOpfYKkkiB8BkxP0OexTfEoaWOLkHah0Y9KoMvT38O8amGMG1voXusQEf6BDRuo47BVcKm97gN8xmQhT56YP1LXWPalTO5lKSNXslDB37g4gJ3pc/swxqN/Kf0Y3Gq3mm4TSGbbSuBHQ4YnMwsMuzNS60J/VSGLKoUHIBZlNGwSgeoQNkMIMPH5eIEuDAxTWptLlm0nIjyfLUSp63qzW6D7vZKRGbnu0LUNg/h+6e35yegaTDvp9csd0+mKdYw+ztX3rVX6QAHub1ROLwWm6IxpKmyfomyXcO7XTDcn0t9UuQaTsq1xBKtP0sqzXJJAERpvmYwMBkOYbfGAIj5jSeYiOvPa4ucMO0dHI+VUL/REW3h3neWbNngWL339MSrMA3CJBUgSjEkgmJbien3/GROcA9Jykd6b47dKHkTPdXnO/O8peZ8tcm0TasuQtRccB6ke1qOXiP8sWaQGA9RDqYHRO2kTNHeQvoa6UwKhMr/X2SfjS5yeCwFmhJwYwYxplfk+pmRPWMb6yfYiO+pT/qeRBaVSXeVZjeKSzxD6Vdm4KZvxT+UOMWEMIv29v5C0XbtIXxJkPkEV2io1sjn5j69QzIKRKicYKmm2K1MQXnUd/ABUkzNBFuRYQpWJL7dPThblUuassQH9SrN6o9RlvD71qXyQ0ezV3uz7Vrk7gBJSb5KG/DsMdc1Rp5cS2Qatb3HxXp4i2Unnk4Fzm9qE+wmOyMLl1gReKUC5GkUoap9XXwAi1LJQF9Cz17CiH4XYUZntGINh+fff+OmkgP0VI3n7sDUDZa5IF35aFXXMt/eZHZ8rQoNUtp5gXWImfJMm7+/5Wg+66/b+7HnC6jbFlqIDqnlCkGmIIwOlxndqM0/EPuk2rOsaeF6LWWd5DCto5VL1ss37FT2vxZx8tOQCb5h3R7IMseXsNdd8rBjKZm51muW/VjjGhU61ILzMrg6izbP9uLwU0B84boGz5UvRaxgErpfyq51BCoQl3wMB9mByWKEG1DyEZHV6A1Rr0BSrJZ5GSXsn1gSMFjPREjQ34q23CQt3I526RpWbLyzZAL83WkgfpWG0Wgu8rPMeDLB2NeSGOvHIoEHLRQqepDSl4Dpl1UUVUthOVB8lqmuQsCh0WC+cRQQQVKOSVuO2Li/5Vaq3P0sUA6OZSQwNVi4YY3d1sdTi6rNU39Wbw+mO8owI5U56AtaPciXmw4bjcmznK55qEWwQer6AAFPXp51xfOuI6+RLnZV3ngwz8eFAHPVUNgMf6yVpc05au3xBJRPThftio+mDs/pz2Qw3wAI5XImX2iiiReviLn6SQbXQ4JuG27Yp/eQlZ1RiFjswAPiZdyelM4ne/JcLf6mdb7NI4AirIPtHXuxr9u84JSk5vYLkI0guw+R9pmFv8X+HX25pdrHXK+HqGqV15UVEed26FaNslfV7XuyFGJlAtRVw3eSI1u4nSAruMTH4hzdNJtc0apCPClqfvhdB55+CjWr/iUP1Sc/rBV8ZUpbcUJBuM8TGZV4yh3ePCW4V41GFxRjb08KNRwx0B0/5hZ+qEJwYNYeudi4h07o2DpMqs4+/PrZbOMa9iS2ZUlAfEBgRIVlJMY4Atsv47S6AEL2KBZCUVj9bUIBsTasa7EmmmuzuK+g+p+ceuQjLOX8iNx2ih8Wd4/jxCKwFNiZnas1vDsHoim7aF5Wr0VcnCJfppz+/B0p/f6buIQk3ueqOBH8YVNezg6lwTHhsyhxqhljBZH/pNxzW6NqWl9fRw10ZKYEDUissvZburkM5jsmpuT/a0xFLcA/7WCU8BcqC5rSVIvE1YNQ2Wp8Yn665y7DZ/RRcCB2zGpsaWNNl49RWN/I2rCtldAavlZ3rqJQk43n8DiZxfK88nM3OiMJnt71X6fp7+Hd5BEgUv+EgOP/g1+PJOQv236H6BbfkTdjoZiJjkiWKeLITrcyNy6NxLeLoIciTiyDQCjCPqe7Lbh4F0tZ/eMAPSlgreuzSLosq7wtq+pnuNFlU2N5X7DCgUl84aYHgxrryk8Jn1Q21r5l2zy0xhGjkxt/arzuVhWPpprP0xdv05wopycpBeZGWTWezfRUAjkIzn/hYDGz3LqVYZexunxwf9yk7/J1p1mIjGqBFqg6A8sDecWoA2TEJHkUaeaBf6p6cXugFhxlv7Cobd+m/zlJczpV77J865Vlrac1+H2IBW97eQVdbObz+Tl0IzzxkHGito/am9bXLzjP8Ziu+Lx08cnCpnuVaab8e2Plwom334zdP1PfpKoLne4JHapf24WIl47f6JgUCp/PTq6b7btmcsAfLUErU+2QvsmsSRXT5ew4Lun1ds9WOm4FiK0RKFkxd+m24RUBXQhgi/tFN6pf9DbtmI/Lj+oxQBuwwqAnJjoJoeWk0JFM9vGq/+wd0QARHz8FzA70fxun4J02BPQvENveSt4CDFvS1w+VKN617KB0Nr5yNF/CiTj+hat6wtCSHeXs3v0L8qRK0u8apcz3GlJqCNZUWkdj5V4lDkvjCGZG7dHwyfL8kFSQ4ClI6zMEHrROmoYCw1XTY+UiOTjryvMGotU0qLDHzlFUlADTvAyCJki5XedOFhzKB69eikcrC7w60F1uaPFqkmektJLqYidwXPwpLI5dZEbIZ1lbxgOG3GAnRuUPKCA1SsRQZp1mKGc4U1sQ64kiAvJ/Ty4v6Fqv7ixo4PGv0PfWOzN75nJicl1tTKhKU34opSEqG0Ja5xq1mxsBn462L5DHW241n1vCMJwlMv7TFpyX8YDcvotrFY5deAHSkNLhQ14VGvrHh3PEUC2n0aH1hQtoX8XniHo7VBZ94goK0zriaXM/z4E4F6ZRRWlkCvqQ6XKeUjuWEAJ0EmIatSIh+FLw/v0FDoh7wowJmpSUl1ET6SGv5toY2G2TjHGkYuWOkkv9bZAnbjZPpvmXI+Y+NuKpDYYCzj9LzY3lYr6FTnEMybDTaMPpsuL9MkHcWW9dstV/9tYQVyTgtFYOmmbjWt+xRNmvfLj+5M1HyYvH/eke97GLvh8LDAVmqjG601Gc/d4QEFbMcasohVsnKPyL6TBeHTUdTh844eInTOVrrojjE9IM34UHEADcQDXBibMPmuLH9SgPK+jrz1tVlM6vvc7082M3zNXMGzBWYW47yOUJOEnv3+XOsEZXjaPIu7RqQr2gPDLvgMRggoieoiF/02WhV9/0uZ/eHL7QslpdCbCbyUmES4R8ce3uO42BA0S5fa1eqqLUzo9fTnOYaYBjHB/Ch8PnOkY8dyZF5kqN3V7ZgQXA2ZWUkywRkIn2C8ws2motvyniItGcWqUZBj3f4piIvER2HiH+ClwjAJk1wrvsgCm23gcAycYGgGxa8BZu6K0cDZjwELi+kEBVvZly5filzmsiZNA+pY04ulF1f/Nv7Mn+8g7VBmxcFWfSBW8mdBNJOIMU9gnAWuDR3lqrSaL3wdiV9RAgSXO6ikvoC0MmgTTdyVGSPR/i7cozEeTIgenYKZlR1YN/A5eA4OJQIB32M3T3hNOOpXxkRmiIWQvivPNfqNoNnxVyJPn1rmpDvhA0qfXwThg9O6MZEnnYfN80pWNBxLozgEOsAgWFoFtGN34WdesKkWaU/FI6gKvv5mvG+Q7jlV5yzpHOkdWmpRJ4E5QmVbD1utyVjdm9hydo3O8Q5C4tf94YIGN2oWiuR0SzA1CpjzEJ2HeYDxIcEeLu7CZfD1bGo9tpv+mxLWDwyKBp/uIvJi3mlxfi4Yt9c5C/siVacpzkfkfFu8TI6vdau4nALET2noAY/V/W4gscpw4C0TQeXgWiLS2tYfP0rlJdLXdFX333r+VRs2sT2QqHyGC3p87cXn7tOqR/bf9iKeIJ+VRXIxt1Ojan/GSTVuWrZhxSPcpJ+M1hwkmzOth+6ktbubMsz2bm/A07D6WsvPmz9HYf65HXl3w36moirs6DSvaFWXMnoQUzzUVlmDeGIaF87YIr+ZnZ19sJeFumq4WiC5D/RPIu7J1gfsnUYopAmScQQ9Su9avdJZG3GyBZboOa15OQtNQ+9doECZ2bSf0Xyq0u6tdQ0hAv+anomoTWUstzthlpWQ5GEetFlb51A8PLAHY3z5Eab0TZF4QuSkVhCybCTusvx315vb6uGlix0LTpDwUKgx6RvAZKvgYNz7SCFlM3j7AIxuD5/a28mi5eiWv7CJf2HVJhwWzVUv18qjM1PY8Qy0qsqTaztg3co6CgUakTsrF3w2r+CnNQ+3NhHwvA0ETVUlKT4asUNkNslTBMhS5DutMfwHS8Q2CKH1tToCkhP4HPqRiaTVUlDLIn7h9zBbuW9q7pqgBvSTGSA56muU/GO5R8HeaLMSh8wLRvnRf8+UfAbXzqx+retmbbJQPDLChenmUWOA6i309RbesQTzzihYXlMXmjWwuAVMfj/c2p4jfKRtNUNva144aH6/aMod53bt0PQCw9v041MANaUt+Rr8v9iT8woadisC7p4Ywy7ikbJnXt0ZqVM446ixsG+yJJUgWz1YD5eF60NPyduxRmB6qVjo2XUmDrEZ2GlMIo43pg5KRU76OLwzz9wg7PO2B64mZNz31uBik71pHpVPNC9tqpGkkmQZ0nfOGR6ckFqA1abA32yFFDBfSfvJskHJ35P4NK1DQ9d7oNQdn1u1f01JkPXfJP++gO3fSQnuT5NeAUblfZiDqCuqd4f9PKa2IVwpcMF1UZwTNITABDgpF3RPzTDjdBe5V4BZZvw2C4yuzEI0fpBBqnCr1XTuPQ9hXbd1Z8to+uCNBP3JHU5vRxuDXRtDOA/s/ZCIzmbbbcYzDBnbqPUdESlM9RZ+fZ4XFbO2OggV+BHzd/+YALA6rhtsmYBdfGrPvJUP1NnvGIHXVAxvGloVqsbEEDBsnLDSfWj32HgtPBbbDquidm/lzHJd++BJe9V54oD4/2tcWrcNfz0VrMuPkbHmaui9gtURxmINra7qmM0s9G9+jw/T0L/eH0GZYT5P68UaFKflfZoi227/4c9FnS+khaEucQi+oGI/HLb3A2Vn0pAi9vmGc+Ds8r9yL0nyHAJhGix0aHrWyimJPz2BXubWWL7Rejo4IADQq+s97jcVkWdeXb+mbKQCQya4atN1jmobg3WwwmzoQ8TmHbm/NwPXTsGO+ICKsGgwjdILlr0rptsimcQ0xcHgMEAGQt+VCxejlOR+5yTFq3WgJ6nv4DSDPsL1L60qgXiDadU4yS34CBYVJN62X+/NTTHgtRsZeAPjxB0tbbr9CBWNq3hLT+l33oOBqxD6JmQTrpSpApePfmcHZlBFYTaOCxBihiri+qLfLHGLJCUH6o0agqySH/7CsRbjbQTkirlIpvaFEwmLTOsZahBdvdrLC+UTCDX2EaJX4t8E2kn+vBU0dlbQMFScp9Nnwi4wXM4uFS0bS7KrX7ZrD9krgx4C4k+phZsUNFxMEcIlixWJZJAaxZrZZXHgWHU5XpyHSgarrY/AoXol02l/mjVc2v8RVFD85OWW1JdLEpcK5yD7b12mbXPwMOjQfTo+a8hvvON/97DtDRjObI0ZdIzoFvQy67dAcVnGCrrMy/vMJCVlobJMy8HcrPJwTSpqUso98rcBa8Nf/o/7yzjvkJwc5ENEBRPy0HD8ULfZLq0Oeg84zyj3emKW4dyxokKlPSRQmHvFg/ejCGKV3QRlpllfesAoEHqH12yzYNXw72ZlacAmmgPxcpOnScDe5yMhQVXy/mpB6XaNbTwv+WDYPdHShBzqu5/u+rKpdlGLIEfUcbQy49Ogb3BieakdSVpK20IwlmRYAg695jpZ+dT5zUd1G/9nWc8FoWxDkzz8+4uQqYEZB+WsNrwN+hhz8Rwt7o84y5PfDSzPSMkR1TGAY27lNouv/5GE0jpe0LHq9DqkDKL+c0mGKYUnLV7/G08IuGimXrfDRrtVSVYm9vPSjqTX8MUYg1ODxaoH6v3FBnARUoH794W88oJGNzpPaAVCPK3gPdHTx5RToEjeeSR6WFKqDSX7avqjhazcEq53wQ6lTlY/6yBH9XBF3mqBYh4ITA7mLNYz8nyj7GOZsqIbD0WoAbpVuEqRiQSEzuOsuTTZfZC3j2E+PJAhpB+lrD2OnRLzp4/zCn1urEmZ7FjYZ+7oZonZVVzzTgjXh8vbhiSixzGk+7QMJZCmhlyF3hFHUBlmKd7eLF90uJEqCvIOuAVFSCKOCmmYVsApgAsNIjK8T9CVbVh4Ir0bP8qeBXEyZpZoyHbRAcKbbVhcltxv+xyy00MtE1BIYBm//nCJr2+boHdFz6mUqCDJ6QNnmyMjC4zbhFDd2qRo9txrz0gXHmtY52RJfuQvLVmZXao7kWl4YEpCan0eqJ0cXDJ+vBT+8vnyyRfR4hD5c6BEzhwdSPseBkFN2iKAQChJo2M7xNH6Rj6afLQ/z7CdhWLGL+sR2PNiDf/OURdUdvSeM4e9peLU6LvfxDOvXeex9J2m/gsrQr838KgpnQXu/VlIqhBO5htKe2jjM+8ZBo6Y0ACK5W9DIzz+hO5oQ4rj1t6CuQCkntGNR9oslpi2dLnRwWpaQCP8BKCrCeAkSaloL7VjU2Ok3lfmFUb0Wadh3fOYPJV4xwN3Edwk13tsPmN3+s83uRWvgVUP+bGIM+v7fFkuBwsuKJiVvQWtmcmRFg2w7JIOmpsdA5rCQLxKDZWvPSR4zASwBCa0Z43ne8dU2esrGrRx0dkNn4cFki5QzX6muj7Lnf/AaAQqbqvbGNCH7RPHJetDu8mhP2GaairCh1O7cJndu2s2FZs1YRNHfiSmA82JFRups1JjTqMbKXEfN9imS5+HuBTdYFnJ3kPFqnLH6ZRuVM98v+6ke24WSJvoci7o1j9B6ExhqHkQXCts12zSEb/Ncmbhs+n3dZjx0Na9IMHmx3X4gYxzDVs4xchSkGw15RkXEXCMrxHAAE2GiOpdFqRxjXL2shsAb47BA8j16EQfLoX2SjO+lw4ybcVV0xWuDqOA5QaRASa7PQf5OPN3HyncupXK63v73pTUiMN4JfUWxo3PooMw2rKfnLMUszScUcXYOwNLrdAzITQuL++fRU14Ict+Jt5bktV3C5KxrcWrITKn/ZsKhTSJ1t4rt+5jfWNezax8Z3PPa/xOJ8X3N6erCuQ25oAWpq22tzk+lycev5xNlRR6FkCj0n0/6w+rB6f6P/zjVBPeLqdwoVxovUhlXPKT9W7w9XpjQgbxlZ7bglHnSGhmd3/e7jgZCnfU26OODSPhsxBYJ3DOMaH8FqZzeTqb85eC74xZG04GRkknmjILYIxTqFMSL6R6FuuumtU2rhte14+mcxYM43sRccPoXSM4zRqi++4MNpRoYGt06OpVTSFI0xSHjsx+dfJa6TxmDKrjxnSSa7EfVh8tkcwm0IiuDOV6Y/piVZ1hkcAIOCTHtO49dbW5jwhspkygkJjmAlckUMLZueMRBXZbQpTLnn7owOogZP5aJC0PgPRLtkPP0irvDtvoGaS4gjiOhgcWWgllXurKh0FbhevGRMJMp9yPLhJ4VGHffl0fKtn3UKYqv/yapnjmSLCYWoQ/zAwJzTg+XC5MhM2eRVc7Lpx4CInodN5mb6ppGq77A5XFjUKllW12AGqe/PJ7NGLkmY4+WR/bQ5N5CEAzf7TFzdL/CtOXcRhtMIic9xxbcmQIgl7Xe084oF29GwwGP6J4bk8BYsUDwYgBXOLyu+8mu/HtdS1UB1mnCaXMAne+EWyEgcTdZPOEFnXe2cf2GSbDxvZHwq0nAgYY6FrqHT8JT1bd4dEpJ0NyJ7waGXG7CxOyZUIaYXsWaYhrpnzFgLNcG/DDKPCU7H9SYmkUAz4DZuEuJnlodxC3SneOPOSsnZKwOJm/yKH+dVFO2ClZINJG4Si/u4ae7UU2YWyhreNQ0KX6YcKjlG2pMCHCfEql62BOtHgIRDXjUWYnCgvCsTo2H2nsUsRHYWeFD3L9bJHV5tMrGkJ1F9tD1PnJ+QPIEVsB0JvUMwgQXuYpSE77MVwLU2q16Fri3aTbDsgQxfoew0Jcmh1mcv3op5AldCnog1ol8aJcYXFP0TgWQ3lY+AlrBxKN0BlVPgxmGV+fW3mujzjRoV7zezbIqKbjJEiPGm1gPU9Hhxfm/iLbVdikeymRZeQ2nY+VJ+O60W1TFPs2wV05REF7GK0vnInyd1ielwldRMYGHWlzoMYnyIubaRnQVwPEtZF4ovz8nKVGwId9IKMYPN62mPN66XDDIwy1EY/UOQmwB4eg1I5VChDEdmaQd791LU04sdMR2EBemgv8Qd9DEi3MZccafxvVIVMfAVbPclx03bqTW314Y0TxsB71lW9/k9BRHDIV9VtSCduAHGnYsotHL9RjreSeIH4DPAaM7MA/b1gJQQrY/ZhqFCbwC291eAXRoP+mQmQ9xX7Qpn98E89BWZleaJaXB2APh04gtTFiKpIqE+BMwEVo35q9z1nuU4WCBlLFNOlqAMooRDedXlwdMzTdZNiQJEJB8WNAjkUjPp6b6flcpt3tb4EbPlJ1hdcScuhMfXf/QNhr2ZvppfnCMJYONqonEUt+akKMMO/7ccej1T6W7oq1mlGWpGj/HHqT7y+J97DnZdQQ6JA7CIoHywEtzvSdw8QZmBXlaUTLY+W+Jti8gWcDvEFsMtlIC9OabmmrUN9rQho+sgmW755BweLsW4H14y0aWtiff2/1DzT1EDE6zwa211QpzVNhEx+FqcBUjYj493V4I8Vju4hMSMpLhRavNTB9sBieGKRf/XOKNSQ0T4lRJ1b0EsQ9sbyeqU7XZFHG9aIpQKyZrwECwX/z72HGuYh4MVcxpOf7GerKk0GVZWPLxtw8h82YvOpRce0w9nXSOGjSZJKseeMmhBeIGRzT42u9JsoxWN24EYGBq8gOqdQ/tA4Ys1s2Aryl0eU+VepCM/DfRNOuG+mYzPzYpgNJC8HW08D+wUfZr6s19oE0FqwUganzsKF2uMNqejRVM0KJijW7Dt6+EpmZ74q2cz545Au/hoD62fDimVD8ErwTfwLeb0W9CVJTkgXO+1wQ2AX5wH/ZkCwjsKN7FhTIXEclyK3JNCEvbvz9H45zq17JWFy3/0X0IJIExfQPPHAfPeoTNEUreA7C6rEVS7hZezJ5ic/4Tp4vdJjg9VFyVKQqvcKA6ODSb7KOI5BU73ZhvvicdZUdPc9aUEQZOZPZoKTOROlx3ObBOCMvAxHTc9XsQ2A+mCiWSPQ3pAC5HyloQ0ys4kEQ+qcBa5BpsX+zMqNbB5OsOlT2Ddx16Rf4tSbTgow+B52OkMEXxhB5WDEE+DTWGeQ3RlTVLtSjNwQrIFej5FLOmPlGUKciMB2wcSBG36+M2UqIFyiloAJt0KmyBHysS9KMXPrusqj5qCJo8VF3QANEyRGTclaNb/f7pfg3ajWMfxs8iSi77TvJJapnshEzdHiXmPODA+dYw1/dkBcf3U1y+bkcNtrw28Uv1xe9saHW/joEFEz3wMK7h4pLI40buRPThBjpnTwAkSS2HH/R6b6Mo/h/MhFKMGAmI1WDDQRMfbv/A5GJDdjPQPpJeO+HTp1liehnsbRICW7NfymAXheoay78jfwoNO1V/w59G0H3s18ZFarXRsrbnfseTuN7DLEoyX+zFhu0xV4MOfuB/mmBS18pNHjo/j4yj8cAY4OG0CMa+GGAwGE1/S4cqEE/qXhNOkA600WikR+5AFjXx0MZc+rzOwjxWsUAqFEgeqxY/bBecutLRMemuhpcyyElJEZ3uecuj5Rn0qbMTssLqSWyx3ERRAT1Lm040khxFT61y06DgkPMQDWvuIQKELP8jWRpnWaRh74I6Xbw+vIlGu23sVtESxAvaXx16oRYC2fvOQR4uFrFRY5JjTe5FlM2oYH0RMVL+GjrVfu5iibTgUS7evGIjKI+U0KiAw/ZQ6laE8LUDtLB6ywEJ+a4KmUnDN3rddLbLHlxmJ5jOoVfdalUbEB+l8Qpc3i5vLqA1P27WAGAOCpqNBfCa4PgUKQ1LDtVA/rFAGDFDm16fBZjhXFceMTG4rzyXjkMF2HWFBnjawNDJf5kVo2piDVs5EOaLzCSmjVjz1e4jIHuT5/on5owDJrZO3dOAtRx3MNuYaHpamDWsJp6BASbl76US3AR041ie2jV4kLPnAkfPmT3EBdN0aOEtV0KFdV+m2Y1EIhkr3F/0X2YDo2+ZlotExQrY0aNNSdAT0CBLmwYCawMmG8UJ7PD6iKn6Zp5mWQQXCNpttpXn0WtmV51IYnRbMQuL2/GbchTOlLan1naVIxamkzoGAFLUAHLHUmaK/mBIQHDKub8Rd7kw2G+wKJ3h5PuE+O8bN7llUMC9IVOZo4DrfXdifyW3r92mA+w1wmniCvPdTNn5Lp8WROx2lzuqqhIwhVVFNxLxhFu4Bk/zcbkGBBD3VAyp/NnSs36R/pFjg091zS6VeG5l7Bvynt0GbygoESiU13V1lB/PjLF4mSP3uAj7BZzi6qPqhHjoU9AgxkFugagaVYeoO8WtnIUgnXxp/Ai9xE+OegQvzqojk1mle7271dPd7d80KYj/vDUt8P5WYRg3g0zrCLybY/J5y2jLBucTHGln0ELkLDhcMr+M2ho7uXyC+IiJf/oUigCsGc1uZtUjXYmxb3SjrrgppFFY6BmejRsxTm9PRwvCM7c7lmxAVkhgDskch9MuhM3ZAhmkWMa7KSaDIV8QffGpFoF6MELzi77LHhLMJyglloWG5+PNrRdRKEGyn60zn+cbFn1kQdwAnMC8rSnIQsdi8zc7RCIYkb9BHjsiw6aefVsaaj6FQJgaTM8/XKAZjWvx4rCupvl4Rg5jxSg4/iCUPmkcHiNBmpNvuDkdXHeeC9xUFKTYeU2VKTlY8MsimAyX+YYiVDnMl6TuLUCM5Mao+syAlePhLnjKhSnULEDI+m24JlkWdBxmAOj51N19U1A661JIGS+h5+U+zaCCyWV5tJepCLG5ul6Fcdwq3+s583jNTa5WAP880lBO/aycXz6F1eyYlcAMz4IxZkYlTv+10MiXxRWKUjH+/U7XFJmT61ROLFlR2uNhbt5DVVfaaMLydraNlgRkKrM+UGeIrbeVu86NbgWkYMf37883QtwsgJkKkrRNVb96DPQWFcGgLoRnW8JPMZ+wt5Y0xpkWzNDoBxTVF7Ltw/V8yB9J23imAZJ1YLTExvGT2O7YLn801uSbjk2DoX9dGGlRdkMCiDcuvrFY1k59YzsNPpw0w1lFhHh89kDcNL8daq+MUC13+qMpoGhCBG9V+uxi4eWWcB+0uHafj0/2JXkkJlHlqF/xYRmW0epli8JWJKuHqdF+0cEoBCerk6PZZ01zZl6oQKlH068mBhTzQFcjZyXoYaAfQ54KewW8aIG2X34y8cQLzQwkBjLdt/WGBhx8sKDhVR3mTvTmYnWtVfTw+qyKARnJw9NsJM41MAz3zJow4CP54QDssIpeuSTMuKQ0b27Ji73W8m4y91fKQY66XtyM3Y50PQtu0gzG3pODvWL+oDdafwR8FXDuSpu6ryT5Dbu/Lk17O9MnOHRbSkzKN9eU9Xdl7eMfgwDffT8wgAB5pSYIxGHzT61QDfq4V3Y3cd/v20wuum/utbk151UHlI+HFiXwl8AnsB71rUFtxncm3VW7CZpAYqBV+ZahBl6mBfpHgoKWiNBQ9Mk066ZR2j3+nL4z3o7iOamlyGXmgSCZeOW+jYjM7ApJGr0wTo2iiIgdsWcD7wq6C120bB77m/LJq5YsZZ8+JthgIt1eeiQ+TF2JyACIoca5upZcc8Mn/AnIGpSDk8OdWf20zOw8DJX3ahkDsCWOD7U2eKUVWxWhlOia8efTk54/9Iq9tmcaf8BhPul2cIKeyQPeVgcKaZ8c0qifecPLRx8S3FApyR2CWz2r4agHuUOra3rP/QYl3I78AWN5UEfnJ/b/DWtgAo50+ZWU70tkcTLsECbRIPY4dliUr92zfgWU61KkThtUVJwhgO1VoPqLpYIQMosZy8lEdHceeHlgx5VIDcaO7Nfn1GuJGD54khua2H9+Q2+ZUxT8IAa4dqXz1tcYk/Njo73WE5GGeAGgvy+ysWCa5j89e4oZQNjUugNcAWJYPhJmK1pOegy0TuYJul4bYC9jDm+/HicFjolG0fXH1zej1jcat0PkTbW4VTTp7+a6ERl/jzObU38LNeKy63gEL+ARo3N6GiEwvBrH/Yh2UDw37qdk9Wcnyn/9zBADN9YoosfAnQ7CIxaIgJ2gUwSnZb6/PmBnOqKVCKXqLBz03PBruOplHjrt5hgXjoTB7EtLz4KQm+XVN/JxXVCs1rkOLQHQ5XPzzqIlOGk1UiSN7hDAgkVwLS41FRVMZBZQwNd5hcOhhRZp1fLbkXn/9E6HoW/NR0pdWL+6vw6wlE2PRV8iS1l8QEsc04gwLtuH5U5mz4DLNwUK+c8ll+893HMtDKJPE8WXf/IJ2xAXY7O8XysX0LSjtyMYgihYAtCn/XGw4sn0zlb8bQTxM136tU64WoWfB6kO/9DzljlCLlTiS224B5watWFmUMYlKlTLv6y5Ax76IrKxIOBp9qVxxM0hL5d64tpB/BwP/TI4QEx9mdr2TwwoE4kjS3QGDmO/Ieol+rfDad6O/e+Dw8NANEEj9jAM3ZH/NAb2mNI9sISxD9o031Z5oHTbGJFvCKsbzNNfD1NNo9DD4/vBQtI7MpDpijUQshjZxTw/UTih3Ggb7PimKqYBpPJDUObJdX28FD5XCsaLiQI1tFBUYOZzMc1at2jMC2D4lOdQYFPyoPDBb6XowmcGKmpHPdDK5qI0yafF2mw8/JYbg6GPxXsgYXQGzxx0hrizJW1YBl7sGlTHT7fanOXHKyit4jf4b/xsh/xMibyYxMTCz1uPfFaW2vGBTTSnnxxbxQQ72rEvaRCSOr22LjOT7CMD0M5DHCw14D/njY6obEcIPjdBy9BsBhPslaDnRJee6dANKJoqmxt0GJXaLCGspkXT6WIeZApWkmTxLRwLK9zv68UPqVMDfopVRIlKP2eUai7PqHKpvy56exnJ49EALpyfCpZpetNQY7RkJjTzp6gJpAFxc3wpcNGCSCJTdLwBmM03yBVcUxalklPialH8XrTfAxeb5AZUMEzawHcQBxttFXEodlbnTkAjZNnv01FSVxoyv/iUlASPocTBZ/pQV6yeBxCBK+Uc4RsCLexX2wcBXvznd1NVCmTSL45+rmrOBqhyMSbXtaaW43ZytkDhRocqBLDsVz2Avlwhy7zu9qbRWfKlGx0sF551EEoG4ZtkAljJvPadyvUnWnPInOe2UADa+y8MpYdz4oUssbtgJWgcNTe7a0I5C1qKGgiF6bmmpaKE4FHyBVhMusy8I1U44Mp9I4Y+L4gRCSMfc3n0+q5/5HhL91QywS4PxYVvBGOCoEpqUwIuyLX1SyKOQTJWSjMTgqSFe2fY9qhuI+E2SatSTAdUZxDd/ExBQ4cdDHPHUOYzSdL9MGO/VvQbo4wo8fhwpysnt6F+X2fAIq1JBXe1QABfSgEs1k/0DB26QK9MzpRV72eQkqmsahN2DQ33Vnm/LcOd4KumAnwK+tP2LnPQuQ1RFBuwusJ10f9F0gMMl7MG1quw4JgPlBosyX8LHymEFDtRtdMse/+LkWCLC/dfJ1duoB0Bzl2piWoPJnxHSZqjnLPP13bQ9dloygMp+Q1+wDY/2Zt3tRjYkqjRhuVvgZsDE0AUAZAVl3WY075fgl0D5hZWdCDHNSrbIsYL8MMgPgO9iLcXAAraIog1gGCVqctFBX46gmDocMETsqh+0gupfkveVtlI2fbsI4NhqjHfUPLiS0lV0Rgm/kEphNkN46rQ6Pg8W056Jrmx6vjOqlNm1mjNt+lbNWO6ioTpe9U5ITN8S7fMjFwdJdD0058DL4Z37tTEBJF5IQVz4KZOVgIlmepnwsKCbwQ/9xoMaZ6I+s0yg9/yDhc8Z9RGgKwIcc0cV8Cn35uvlEGZyERfmnWNxnlIpOp9RJSkP/S83OeEKFhZaR6sP5UAUVQd85GvVvapHm0nxeDnPINIw6I6ec/pzswaXfKywboLjriMZkNEZzDqLaUeY5FsbSR83VFDfixLv0TmDwFFdJ6MYVSBi55jH2pS0z21MpjpK3wQ0x9Ol5UCbsmh7bXQxUg4ZrKVG8ks5EtA0L56jNYqOwwPvUpcRnB9iFn1mxqKa08dIpXLT/DrSd7166siE9NDJs4H7k4psN4e7+Xdq0TT0ctyr+YEO0EURA4evSVDTihM9gJC9qXApFPH/qfEcCTMin6TTAXNwRjw7ZhkQrBai7+AtsoIAHZFiZTnDfrvbjLJfHNqzih3vqeml61aMFUy8Cv1aetjzx+ABMF9aeIXfIhdrsEG7aCt13/QcJf8aAIUEmy3LhmUlClTFTgNpeH6sB+VR3un82a5tmZufLbLUZss2Mb/FrJrr8M7vHD/Ujpii+psnhj5U43vkpCF1iz/rTqTRlDY4yze4p28Ew1QEDOaPKe5zSDkdxQJI+lHCZxy+jd4pcwxztLgCvZWGuqs6C+2Mdz9g4cdkKaNYasuCRCI0fFMut7UlKyii26u2ujonQJG3rxzb+eM5fTVaQ23Ox0q3rfijB2FQaoi8LgWxABQe1t/NsprZm285Sj+yJsIuEVTUvnt4zk6pxCrxMmn2boZizldE8Js6fJPEYgyNW7DRhPR903Cw+k2Vg+0HbIZMR25/y9/yQ8qayj8dRgydBtJdt62/c0JujNMV8X6VlFme0lqtX7nlJcDZo5Nruy06ovHIuVQIP+P2kS7UCqOCK38X7QGB5mTCqjJjqhwp50SS5BtWZzA2OLGCXfycghsvCfcNS3H4w7j9J0vbOlBr254mDR1l2oVE9eXHoTquL1eStLQOBDX5z7+xHPFCsTU5hrqCZVaAv/JRDhJCwKpzOuRC2dLa1KW9POmPXnOn0CHdzikH7aYDr0CkG2cYiBuV/4m0LIJ3IvPavvGAxJIqGjiYzGSGTmz+IQXUFpeQF2OtO/pwKQWvaWx8RFn0PmCONn3cXCOLtDGstcA4LqIdYbBZks9ckhrS4dkgXzE4viK08vtOZ8Od8dTd15kEMyhjBnCdrLCtHqN619dEd9xIOQTgA1dATI9p53neSK40/hcdBewBtbguyb+U7uL5jm32GECYGN4muU/HE/LwFmfNi60ANDJjNf54KDApqtJh/ogZ2+OZ7cefJv+w/Z8j2lUhZ662y0gnitXsVrGOyBi+RHPn3dCJnVN6/J4Z4St7A2KoabSdCt2DZnBoSZnO5gbwHzm9rgwa6uS9i1stj8fhSGbkv5yH1txucMGrqDLTHoz2Q0+5lh71nBdD9BrrDKhYzCe4xQ2PneRw5V0Whqtlj/s2DMAf4gzelSs7/PuLsV6o2RwjEDhyJ2fKygtIPXlif2c5iDsQ7Kebmxd7znhUbwyD8pK0NotOFKJ3uQQ1SmWb5+V1saGFKqRstIp87Cn7tRhG5lT9ztI1JrFhDK7JOoqIIPkRtygpWaDPu/tf7qcbP5Ct0cx8doAkAYY2PZx/ADmZXGNH+FbDlCLRVlBj841SUIq8Tot3exxKXtL82eaYajABYJohl2+VjBkuFpLr5TaeUMEibVNN94DwNW792xILRyxLJOPSe0zi6IQg4mMINGHY0YUOwvc/qDJRRDMoJIIzDekMYHJh7Fm31If1y+9kpJCo5Zga2Vl7DJj5Jl9jarUKD5yDPKjiCbFex8GdMOs5R0yUTSgw7ZqKMIQA9tpvcEdflMkgUIs4V1hPQ7NUjY40FBkVuzaEVGfg/IXGSq7jSkq3iT+vs25V+7Z/55PO+9OINE+5/xemBytMnSvIfcog5VDURGDMSTLMJfMKleglHEg/iV87c2ah4CAeC7WqJSr/dg6aDuW/CZPS+O+RwYsoyJu/ec1AXZhwDEcuuDLh0ATdYiRDI1CF8lkMgbkNhiZC1/AW4DCNLyTj7NhmktnbYCs/rpeB+wNcolfVsmn2HltvIA7u6TlBd/6XgxHBiZ7hZ5xE9eEmJ5/9EDti7U57LqLbl/lioSSPpp+XwN4CfLw2MAghcVR8GCGCN36VlH80hcFwZYh9JS+FT2YdPWO9T/55jRKzISAB/KPuErlQ+OWL8cqD0ygXTXs0MqGPZw6iswiCOeAI3EgEFWweEnpWwBSl7nRUykRJkH4xrFC2WBSseqR0RJ0ivG9azf9s6l0XxHcCpkrPg+qf/Z28+kC/pwshBRbL3+4R2+vUq99ENvJq9Oj3RExBI+9Ej08moIT5T74wzcgo+VMndYdetKlB7zXnLqqPUBWLneSCy1mdFBw4AAhK3tiux4jyLadtvC15FjVb+BQfrXt3GH8batMbozVCBMW4fbCkfcAZ+H2PR7KnV8Dz6/Yib2YgT7shalKZEjFzj30R2OggKve98zWyYma+WmwTIXcXAxuNAI6+2xCaiHGStRNYxWMbxlfzfv6JzDuRXbb0q1ISY7weJPHgZky7CLTUGHux1Wol2OEzB50iJ0RRtF3U0rOWKZXasPvpKJBSQuarWj6Ma3NTE4Kff4v+vpC7/mk9RbwcSry+lT81ii31kimPLGnw7GlIog0f0HJcy9o45n9gKt6j9o1qbRuQjeOHrOzHo8pdvMrVa63djWK09Marps8/ASx6yHC/obqVJyicIhURbdinoe5g5Z39F9n+EOhVGYNwQpYNmaS0DfrzG7MyXCMGq0Grf5WJsr9KLFKpTfK6OuvXkmWbW5Kh+SplICfkB9MWL907+k4ocYdHLf06ckvTFHwv3gxMHSQjJPLxxgNkhvIx81zbbMqVijkzWakOO4b918HF/EHpOSdp8i0npoi8finLMyIGSfiI7MD5xxcGKGsJJVENJr8fr0kJGJUOde3aXxORaYk9J47qbrOLRf5EiX0avCbDbXTU9dZYtvYa+JvfV9NA4AGmx6CYVMsiW7a/W1OGEKujcVC7ft2lobXueQz5cdaM/vQeEju5DsF8Uqd3iBusEb1b3vGmm35rh+V6ODGonNOUE/M8py6PpAJ+U1iMZONY5pdxK6SAeQF72dNoRTqnG5xcZTNIu14njqPWxHm0LVyx9Yw0eZ3JiRMJlQE45BwQmtKHqiIwRcxhdl5siB0S6FTz+sNgYBDu06WdOrG/QLkABH8s9JdpDKaLDIQpm1XljuRB3gYB1RONy1ezrS80gxlnZqLepP7XWqPhz/p0AiwWS3u/lMkGuw56/keEnmW78dSgy0/uOwDaBzRmgwAgTf3tmzeUzJR2U7HYdRlgROLuLz8KWlp6Vozys/ue0QwxW9nKx0E3516gkVEntxAdKTQbRpv/rBMcr+6/6v+hfo63RPaIC3ByCptRash4/qs2ugCHqSw14FyG2FCuW78jWziKUj7q9sfFjJs2opZtI8guv4NDlqtzjmVp3Q2ZFIC4XjjzVOtiryAlJppdA9vxumb27vjgZwxWsVNV7B1ogKoPkid2DwabWlN+3yTKKXXH22qSTvZ6Kh93Ylc1JAixqn9Vl8wSG5FATzP2llm/KR2inDRMq61Nh+3sqh5fVBKGB6d8/5irNg9Vpn34dmIa8lOZuXRumu6ItHzEy4cYnlshLG4ngwkTI/UfFzdhNUNvxCCfsiMb7eMFRQ3ZanNKPjTDCfC6/FWaSHJuhwhn0c6rpKYjG/AXnhOtyhQ7NezJaO+xD8oHqMnG/97v00sZ7zXr08fGJzSSpfAZpLMUAGaSq07nZ4l06YW5DCs50dhwa8o+ty1jVnsymu5lRk4+Th5AyaO0nG8IP2u407A3BxkQyAMVTDSdtJ/nxB+9WTw+DbcCSK/LUNe6WHlw2kBnHTa1NGWHxI/XajmefffEHm/g7cAz5TyyXJM5voW/7PzlvMbt1o0B3hIUD1rigIaeS5R70zA0wSsu/E8MV/Nv4n4fQFZTd1hSaGnUjd4V7oYrWLw8CJI1n2uXbERy50DxRoIw9Qga0lNxtPSRAB0i3O6fVl8MDazfRNX77mG8adjSieIjL4upUv+y3jCUJ/QJux2Ljur1vqy7Y9/9oRusNkdHwLi8pogKfZhnJ4snntaUZF2PVRDwuR3NmICyL0qn2bV1V4KrWGjcvfMFCIbLZjUhMfbRxzUnSir3iG4ATHi44mZPkWSbhL8w8pQiZokj8KlYxN5rN0LBYxdy1ONq5b4oYCt1+klS/wpSXJf2fjeXXqynlnii7jB7zqP48yN+dyLyf2e/R+q69zTIcblXiP/tgKEZXOR8iBhpHNV8Q7VhOJOs1uZLfQpxR+vZDIeMxEk86wsipLAbxpty/BhEOnq8BpfAgnx62kzGqyeK9ll4t2NdKRI2HLZAZzIoged2T2olJoAyLI6CHZmrHv1FutJ1J++KYK7LRR6kw0p3oWpoHZ5KQS+Y0TxB8sRn7d6awgkdaLlVuCbtKby3mtH8T0XWUQSxe2VVgflWj7bw+hB8m0vUmhZnVzrPbSlaLJEAoULRGbqlx4e/3fsRp6nfsScENucvrCwVYATCdMszSay/3WVYO8lW6ShBNZMhaGSroahxg5YX/KDDFIFztgZ30O8YEN/JigbbrskhZuu1B5UYGva5Qk8wP5cA3ayhiD4xTc79knDL4nKC6pZIhZH2HLiL0CuwFtVUG0OKbg7LTDftW3nhnOHSWBaMWBRN/i+XEPM4hps1f3laXgmYkXBgWOUDjsXo6BeR6YonpAsC/bQVfuGgTRXSL30uKbEuE4wlBeBJX/B+pf6XIsM/o+Yob5jtkCCQBj3z3RFGQRBQhfMhqARLP+bbVFgflTQXUNIx2uOZZb0X3A5s3oCqJqupSK9XRNyXmDKb7nt/4YIclhY00ZBAgs5FNFerCqrCxqFTFTTGME4hWMiwJTwvPtU0+8wV1jX2lC2A6jPBnSzoiUf8XOwd/qlQ5hHteK7kqQU4q4h8SfFVhBoXPcG7GKjtLMwdnE/bJ1UQa06ChzCOan0lJyBWlzr9nGOIWz8ESSiwNcKBhtYVdXp6BVyAY7RTfhzci3W+99HAkSUKZE3g1PKM0lDD82I1fC4dq2URUoYx4B3PlJN8vJXpjiwqkdqQscLNSOuA3Yn7W+WT4wbhaOQV4EN1W1O+Clye7n/XxgzDPRifpDM8wTZE+Ao5TXaa9lSY0PBeypnGgDnNf8+dfrdty1OLLH7IWGeM5HA8TGGDYZVwB+0jrlWeT5La8z/nSIJo4EWUiaPIOl+478NbJsmAlNMtwakbWueWhsG4HT+rRtJPZDauZhuNi+cdRYYqu0y2saOtLH4zup6ZbDWDAWolzi7DrBqKzKnwk5yqRh7FE3vDYhg2pd8wh6tUZqjZ6KyiZz+R9+6hGGgG9fe7cIqwORDeOro1pp9iIDH6S1yxXebp85QEqepteKkGmxoX1WRFS9Bo6YiDMgqo05acgQk4K4agvTtL1pLVrNjZo0iT9Li3fmh7h+0VjzhtabHMMXvdfzjRDgynWd3S+0fVoueyBBKQHlP42d1/SzIJIjBks2S3jHnkm1AlGl4W+cyVL3UEbKwF7PBc5RoDCnh2tu/mcDbTl6SKnJquWyAq6TeUb1PmZcwctFI2zDylsAGG9U4o6zc+lJR8uEpX7xBA66tIdafp37hlC6eXgKiIruYYim5l2ApqBul8JH/mjD50PFCg+Cqmx6m/OXV0mg95LSANjeOSOngGRujPLO2s4mNpDsFyp2/lqjJOHujGH1USvfKAY2tBnF3RlvwaGmRdmuZ8Fvd9Cu8EphlVUtIvD6aA0NQzB45MmJwYe6976tjRoABl9UPjvdn540/BGHtwlocc3SErYye3MnKDJ62Ee9YFkgT54BMwWypTLyL3J8WablGCDdSgKmsd/imGZ8AeBm+EcUNSqyxxjtQHxzT2HVUrZg2kePAaa0kLa60c174hWsTuG1DUqz3dsFflFFH64LFz03ZLST15KNT2EGfU/kAgq/hllEJTyFNzwcbANKIDEZmMFHk7YIHFiYBDgTuCl7GRJcFrGDuoj1dXCa281vl995OfNgjMj/ZdJtXn7tkInsiHHvhqh/lVbevFkxVcqHxnt6voSzCthbOLvyd2eRmgbIIcw4T6Ybv0tvenhN585HnqZOZMQRtijT9x1rngYS20YuMjVRNG47VgXqgh8tZ0QwYojs58giCVp0bGa3EwScDEU2CzfZmy2Uj+G5F+90B7fmtoR4xhLOVfv//jFvB+AJTvJ6UVdxVYXEfKugRQLcZlIyrmhImkQgtdnnGD04T74dIPs4Yb6pdlCOT4UCmPtM7ISzeVmSi2FmhR/tfV/87s5ScOh0dEHzMiwCp7IOrzDvyUFKbYQyZgQiMXwG2Gv5Q8+dyQbHHyZdPNmj1XoqpmYpLfIpijTLk5b3e8cJrtGEnCs451rEZJHzw1eXC5lRjfg2+ipRvfHHCjHj5ezkrU+Kd30nAf5Di9Y3vuEIlHQnzsCxeT3OkqOkfQuooh6Avo5uRYRvQcWXxqgbGXwk8o0pOTciCp/nDym8vIVMmZKif4IMssTsOixVLauxqZ/OD+PrhCqK2crzaOT3cKOtORvmpQt3D4JCBl3kLSyW/lyaHiGuKYIDEVTpQukJcSVkn98Ke/06HF/ff1a95++RQdveW11Q8ZPytfBZzZ7XJS5DD2NR2y3Cia/L+lSKxgot4iC07me0a1NCZqg6OIw9/8MyoHPVtfIDuN1Wb3t0y2v/9P5mI3vzL+egvEY69UYRzRV97gWUQ6sREgXAw0k5A7epKfwK/rcjhqX9QaYsAgoW+xp3DqzdcI5JTLUO3GWz0JkbunTqmuzH1A7JZbK6OIbvqjbmY/6ted5Y21IEdZsFokXmK3I7HeZhYEktZOGHC1Zg/FPgbOpdaRmwyYh601iA8EqkIf/sPDYOfHKym3c2Or4MZBcLdpIFpWIIRtp2fjwgiQzYdbdooW5Up8aDr8vhKQyCKRSwiMcQSwDCPYMxQWruwUGxL7UqEMDTEEheLvfaXoF/xz1/iD/bn/D1DWbSCam87M0Ho7GMkS+xOTnOQB9ghyF+3UnxTZaGunqy2DivHfBJRqxx6kY9AO4YRuVqrJtShJqdlxPNPf8wNuXzpzsVpVkIQ4KK6vL9jzR7R/c2MLsFJwrdE5jtcIdubhqfqqWy6IN+rW2PgUd6qjuJU01eVrpfdXpFAvFLWOff3X4OE9u41PuPIxlsvXKNlK40QOtF77GIvzobiSovG795RdW6k2QE+jMyg8x9vM5hBhbKIfx12DKu61uj7WueWKpC38DRy7OYlB46Dbp93UDa4uvs6/+PV1KpCxa2cfW/peq2Jsu1R/W581UxhP2a/vK+hQ+yfxisdwO6vO80aUYl4HmhKOZDz/aNjHwLhNsMMq1zcdtrfxn8E746c6EEZURIQWHKe+MdDxu/yh9GOlrFJNNdYEcuTfv9Cu35VOC67UzfQExZl5zW0v1NCwH8QKGJLoKMOMM5vP+4dV1Xaqj1WjXjbEPnn0mhmuLELg9o2uD+nZsUu1Al6hCKqcuxytqKleYEgPRsjwEkRfTlCDQK62jJW8JrsihPoQzn0PdbiDBmB7zzij0NXnOOazW7F1ipzU7t0FGl/qhqZIqB6mI4CTKJHlZQ9T6GTUvD1GNDut0KlOy+uvzKr8QGW89qWYe+4PAtHsAjwbRcTb4DtyhdgM7hrZW6IInsnnRnYn7vr4nrDOS17KK1+buZn5LJEIrAdYt36R3R108x+1OBArlEvIUPmDCYabWlC+h93OoQuEOuQP4YL6ivQL/YWzTzECxBZnbE7ENR/ZPcywXmS2Uu1oC/OMVaLr+yYraOFk3mWb/wCVWWxQKzg+nHFx0zD5uM0u2T765+9OZNi/Ue4d4dHZJb7B+rI8scC/AHRu7kP9A6pukzrSA/w6Ctu6/81D0V1yKRYZ/AYGm4nINezsEA1eSyckbBjZ92Jfr6S6PT3RvpG7tx6Rb9WyZc5mvBCwmkFphHihX1PkTLwOsYJ4zl7XUXH8GG8XKBQzqpwIjLr3XrDg5kIx+dUly7CjxGCel8lCtzKANd1nxydBQCRfxYdTaxlIcCgGnWkfoaL+5vuZJJapgvm0OQiGI1I+W0G7PW3PzyQRivKWP4ghCyuZ0MbZUBHCG6NCEkuVzFcxQ4yPxO7R+Z0QqpCKSj1r0KfYOfl+L6OUQh1RzocJ88/G90Q+vz3o62fsFeUsaB6duOw4fzc4id+V2k7BYxsz682HTXChvBkbgdVChHYnv+w5hR9h0E4j86KxJaTotn/y+MmlLvV2Ik6ooWc4L8/kkb3LikDS+MjccIQvQJqXInCymAOo+ZQDxiylZf6BMgypsVbe6I7XIvNyqKlfJDsx3/bk1np1HCC4OjwRLpq5NrqQFhLELzKiO7lCRBGCM0pC/Hk8UYVR/8R/jIki76ALH/ZUjAFTuC/dOS4aO69+zL21MWCNScxXhx4Hor1k+Pakmrz/CEk3WUBMY+D69eBBsjHaQatCLdoiJwTAieZxgyVXRFLNzGGwgxD0/QNGrZcErWxWBhjwsqd9b4wdXSN31RwRffEEpDhh9RD1rFDStjXZKZKG1IsVD/3KJ4rhg/MotKGPzO4SI1QNXZQWkJp0qerbTf4mPNOGDJPuRTyYHtaWm3b5Ss8ARxJE1baUONG7STkMXI4G0MLV6qDxQ3LFaV2XVJynZ252r2yohbgulg9MRzFudW/kknQPBvYoOYw4j6Rq03WAZhk71z3fMZ756EMFEFeeY8pbD7Lm0buWdY82JvWNwHOF9ZNq8HkC2Dx2HBJF/h10bXgUchaom0s3HALuBbflsGZdJPqYVRQIxfjOFGw8J8MaOZZoSTSKdI1mzswwTKk2QqYVCtMJ5O9AE+8vUJiknpbcfrJIDf2DuTcM0QbP5lIVyc/F0J2osDGVc1xx1Icm1h7LkSiwUVCcacMfJMT+sn1vcYmY4LTNQESJo5v78kTwZYzya+hmE9PxrS1wNK7ahJCBVNB+JwA9D66mO49NfPMJLCZJh4WDVRm/g3iC1GqV2Qm2UM05gzWrGMEPID3Pbts0BqpFJG9dY4IMSwvRalEgNbXZGK5RwpYAAAAA';
const CSS_CHAT = `
.ctv-chat{display:flex;flex-direction:column;gap:8px;font:14.5px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.ctv-chat-ds{display:flex;flex-direction:column;gap:6px;max-height:230px;min-height:70px;overflow-y:auto;padding:8px;border:1px solid #8885;border-radius:12px}
.ctv-chat-ds>div{max-width:85%;padding:7px 11px;border-radius:14px}
.ctv-chat-ds>.nang{align-self:flex-start;background:#8e2f2422;border:1px solid #8e2f2466;border-bottom-left-radius:4px;font-style:italic}
.ctv-chat-ds>.ta{align-self:flex-end;background:#8884;border-bottom-right-radius:4px}
.ctv-chat-go{display:flex;gap:6px}
.ctv-chat-go input{flex:1;min-width:0;min-height:40px;padding:6px 10px;border-radius:10px;border:1px solid #8886;font:inherit;background:#fff;color:#222}
.ctv-trong-the button{min-height:36px;padding:0 12px;border-radius:9px;border:1px solid #8e2f24;background:transparent;color:inherit;font:inherit;cursor:pointer}
.ctv-trong-the .ctv-hang-nut{display:flex;flex-wrap:wrap;gap:6px}
`;
const TRAN_DICH = { duong_ty: 'enemy.chinh_tu_vi_duong_ty', duong_gian: 'enemy.chinh_tu_vi_duong_gian', duong_gian_2: 'enemy.chinh_tu_vi_duong_gian_2' };
// Game vẽ trùm bằng hình thú mặc định: nhận ra theo id khuôn hoặc tên rồi trả ảnh của mod
function anhTrumCua(x) {
  if (!x || (x.kind !== 'enemy' && x.kind !== 'npc')) return null;
  const id = String(x.id ?? '');
  const ten = String(x.name ?? '');
  const la = (khoa, t) => (x.kind === 'enemy' && id.includes(`chinh_tu_vi_${khoa}`)) || ten.startsWith(t);
  const khoa = la('duong_ty', 'Quỷ Nhãn Dương Tỷ') ? 'duong_ty'
    : la('duong_gian_2', 'Dương Tiễn') ? 'duong_gian_2'
    : la('duong_gian', 'Dương Gian') || ten.startsWith('Quỷ Nhãn Dương Gian') ? 'duong_gian'
    : null;
  if (khoa === 'duong_ty' && x.kind === 'npc') return ANH_MAT_TY;
  return khoa ? ANH_TRUM[TRAN_DICH[khoa]] : null;
}

const TIN_TRUM = {
  mat_na: [
    ['Lai lịch', 'Kẻ giấu mặt xuất hiện giữa cảnh chính đạo và ma đạo hỗn chiến, cứ 150 năm một lần.'],
    ['Khi thắng', 'Đạt Hóa Thần viên mãn thì mở đường trên Hóa Thần cho bạn và những người đi cùng.'],
  ],
  duong_gian: [
    ['Nguồn gốc', 'Nhân vật chính của Khủng Bố Sống Lại (Thần Bí Phục Tô), tác giả Phật Tiền Hiến Hoa. Mật danh Quỷ Nhãn.'],
    ['Con người', 'Từ học sinh vướng vào sự kiện linh dị trở thành Ngự Quỷ Giả, một trong các đội trưởng của Tổng Bộ, phụ trách thành phố Đại Xương.'],
    ['Năng lực', 'Quỷ Nhãn mở quỷ vực, Quỷ Bóng, Quỷ Mộng, Quỷ Hồ, xe buýt linh dị. Càng dùng càng đối mặt nguy cơ lệ quỷ phục sinh.'],
  ],
  duong_gian_2: [
    ['Nguồn gốc', 'Thực thể ở cuối truyện: Dương Gian trao ký ức và sức mạnh cho Quỷ Đồng.'],
    ['Bản chất', 'Không còn là con người Dương Gian, hành xử như một vị thần linh dị, gần như không còn nhân tính.'],
    ['Năng lực', 'Kế thừa toàn bộ tổ hợp linh dị của Dương Gian và mạnh hơn hẳn.'],
  ],
  duong_ty: [
    ['Nguồn gốc', 'Không thuộc nguyên tác. Là hình tượng Dương Gian phiên bản nữ do cộng đồng người hâm mộ sáng tạo.'],
    ['Trong mod', 'Đến từ thế giới song song, trán có mắt đỏ, không chủ động gây chiến.'],
  ],
};

// Lạnh, lý trí, khí chất ngự tỷ; đối xử khác nhau theo quan hệ
const LOI_TY = {
  ghet: { tro_chuyen: ['“Cút. Ta không nói lần thứ hai.”', '“Còn bước tới nữa, con mắt này sẽ mở.”'], hoi: ['“Muốn biết để tìm điểm yếu của ta? Ngươi chưa đủ tư cách.”'], tang: ['“Để đó rồi đi. Ta sẽ kiểm tra xem ngươi giấu gì trong này.”'] },
  la: { tro_chuyen: ['“Nói ngắn thôi. Ngươi muốn gì?”', '“Không có việc thì đừng đứng chắn tầm nhìn của ta.”'], hoi: ['“Nhìn thấy quá nhiều không phải chuyện hay. Dừng ở đó.”'], tang: ['“Không ai cho không cái gì. Nói giá của ngươi đi.”', '“…Ta nhận. Coi như một giao dịch.”'] },
  ban: { tro_chuyen: ['“Lại là ngươi. Ngồi đi, ta đang rảnh… một chút.”', '“Hôm nay sắc mặt ngươi khá hơn. Đừng chết sớm, phiền lắm.”'], hoi: ['“Dùng một lần, mất một phần người. Chuyện này ta chỉ kể cho ngươi.”'], tang: ['“Mắt nhìn đồ cũng khá. Lần sau ta trả lại ngươi một ân tình.”'] },
  than: { tro_chuyen: ['“Ở cạnh ngươi, ta không cần mở mắt canh chừng.”', '“Có ai động đến ngươi thì nói. Ta xử lý.”'], hoi: ['“Nếu một ngày ta không còn nhớ mình là ai, ngươi phải là người gọi ta về.”'], tang: ['“Đồ của ngươi, ta giữ. Đừng hỏi giữ ở đâu.”'] },
  dao_lu: { tro_chuyen: ['“…Nhìn gì mà nhìn lâu thế. Quay đi một chút.”', '“Ngươi về muộn. Ta không đợi, chỉ là… chưa ngủ.”'], hoi: ['“Con mắt này nhìn thấu mọi thứ, trừ việc vì sao ta cứ để ý ngươi.”'], tang: ['“Tặng ta à? …Được. Đừng có cười.”'] },
};
// Câu nói thêm cho Trò chuyện và Hỏi Quỷ Nhãn, theo mức thân
const THEM_LOI_TY = {
  ghet: {
    tro_chuyen: ['“Người ta không cứu nổi mình thì đừng đòi nói chuyện phải trái với ta.”', '“Ta không phải người tốt. Đừng thử xem ta xấu tới đâu.”'],
    hoi: ['“Quỷ không giết được. Còn ngươi thì được.”', '“Hỏi thêm một câu, ta mở thêm một tầng.”'],
  },
  la: {
    tro_chuyen: ['“Ta chỉ muốn sống tiếp. Chuyện khác để sau.”', '“Trước khi lo cho người khác, tự lo nổi mình chưa?”', '“Ở thế giới của ta, người nói nhiều thường chết sớm.”', '“Trời ở đây yên quá. Yên tới mức đáng ngờ.”'],
    hoi: ['“Ta nuốt nó. Không nuốt thì đêm đó đã chết.”', '“Muốn thắng quỷ thì phải dùng quỷ. Hết câu.”', '“Nó không nói chuyện. Nó chỉ làm theo quy luật của nó.”'],
  },
  ban: {
    tro_chuyen: ['“Ngày xưa ta dẫn được vài người thoát khỏi một tòa trường bị quỷ vây. Không phải ai cũng ra được.”', '“Từng có một tờ giấy biết viết, chuyên chỉ đường cho ta đi vào chỗ chết. Từ đó ta ít tin lời khuyên.”', '“Ngồi yên thế này cũng được. Ta không quen, nhưng không ghét.”', '“Ta từng phụ trách cả một thành. Đêm nào điện thoại reo là biết có người chết.”'],
    hoi: ['“Càng dùng, mắt càng mở nhiều: mu bàn tay, cổ, trán. Mỗi con là một món nợ.”', '“Muốn nó không chiếm lấy ta thì phải nhốt thêm thứ khác vào người cho chúng kìm nhau.”', '“Nó nhìn xuyên, dựng quỷ vực, còn kéo được thân thể ta về lúc chưa bị thương. Tiện, và đắt.”'],
  },
  than: {
    tro_chuyen: ['“Lần đầu ta ngủ mà không đặt tay lên vũ khí. Đừng làm ta hối hận.”', '“Ta từng nghĩ chỉ cần mình sống là đủ. Giờ tính thêm một người.”', '“Nếu cổng lại mở, ta đứng trước. Ngươi đừng cãi.”'],
    hoi: ['“Chín tầng là giới hạn. Mở đến đó, ta không chắc người bước ra còn là ta.”', '“Ta coi nó như quả bom hẹn giờ. Có ngươi, ta muốn nó nổ chậm hơn.”', '“Ở bên kia, ta định dùng chính mình đổi sáu mươi năm yên ổn. Chưa kịp thì cánh cổng gọi sang đây.”'],
  },
  dao_lu: {
    tro_chuyen: ['“Đi đâu thì nói một tiếng. Ta không hỏi vì lo, ta hỏi để biết đường… thôi được, vì lo.”', '“Mắt nào của ta cũng đang nhìn ngươi. Hơi đáng sợ hả? Chịu đi.”', '“Có người chờ mình về. Cảm giác đó ta quên lâu rồi.”'],
    hoi: ['“Đặt tay lên đây. Thấy không, nó yên hẳn.”', '“Nếu có ngày nó thắng, ngươi phải nhốt ta lại. Hứa đi.”', '“Ta không trò chuyện với nó. Có ngươi để nói rồi.”'],
  },
};
for (const muc of Object.keys(THEM_LOI_TY)) for (const viec of Object.keys(THEM_LOI_TY[muc])) LOI_TY[muc][viec].push(...THEM_LOI_TY[muc][viec]);

// Câu đáp cho từng kiểu tương tác
const DAP_TY = {
  chi_giao: [['“Ngươi hơn ta một đoạn, ta nhận. Chỉ ra chỗ hở đi.”', '“Cách vận linh lực này… ta chưa nghĩ tới. Làm lại lần nữa.”', '“Được chỉ dạy mà không phải trả giá, thế giới của các ngươi lạ thật.”'],
    ['“Chỉ giáo? Ngươi chưa đứng cao hơn ta đâu.”', '“Lo giữ mạng mình trước rồi hãy dạy người khác.”', '“Khi nào tu vi vượt ta thì nói lại câu đó.”']],
  thinh_giao: [['“Nhìn cho kỹ. Ta chỉ làm một lần.”', '“Đừng đánh vào sức, đánh vào quy luật của nó.”', '“Giữ đầu lạnh. Hoảng một nhịp là mất mạng. Tập lại đi.”'],
    ['“Ngươi hơn ta rồi còn hỏi gì? Định trêu ta à.”', '“Tu vi cao thế mà vẫn hỏi ta… Thứ ta biết chỉ là cách sống sót.”']],
  thang: ['“…Ta thua. Lâu rồi mới có người ép được ta mở tới tầng đó.”', '“Khá. Lần sau ta không nương tay nữa.”', '“Thua thì nhận. Nói đi, ngươi muốn gì, đừng quá đáng.”'],
  thua: ['“Dừng ở đây. Đánh tiếp thì ngươi mất thứ không lấy lại được.”', '“Chậm. Ở bên kia, ngươi chết ba lần rồi.”', '“Đứng dậy. Biết mình yếu chỗ nào là lời rồi.”'],
  hiep_manh: ['“Ngươi mạnh hơn ta, đúng. Nhưng thứ trong mắt ta không biết sợ.”', '“Giết ta được, còn trấn được nó không? Nghĩ cho kỹ.”', '“Được. Lần này ta lùi. Ta nhớ mặt ngươi rồi.”'],
  hiep_yeu: ['“Bằng ngươi?” Con mắt giữa trán nàng hé ra.', '“Lệ quỷ ta còn nhốt được, ngươi là cái gì.”', '“Rút lời đi khi còn rút được.”'],
  hiep_than: ['“…Ngươi mà cũng nói với ta bằng giọng đó à.”', '“Đùa kiểu này ta không cười. Đừng lặp lại.”'],
  de_tu_nhan: ['“Sư phụ. Gọi vậy được chưa? Đừng bắt ta quỳ lâu.”', '“Ta bái. Đổi lại, người phải sống lâu hơn ta.”'],
  de_tu_chua: ['“Muốn làm thầy ta thì tu vi phải vượt Hóa Thần đã.”', '“Ta không bái người mình chưa tin.”', '“Thu ta làm đồ đệ? Ngươi chịu nổi hậu quả không?”'],
  de_tu_roi: ['“Sư phụ hay quên thật. Ta bái rồi mà.”'],
  lu_nhan: ['“…Được. Nhưng đã là người của ta thì không được chết trước ta.”', '“Ta không giỏi nói mấy lời đó. Ừ. Ta đồng ý.”'],
  lu_chua: ['“Chưa đủ. Ta không giao lưng mình cho người mới quen.”', '“Hỏi lại khi ngươi đã cùng ta đi qua vài đêm dài.”', '“Tình cảm là điểm yếu. Cho ta thời gian xem có đáng không.”'],
  lu_roi: ['“Hỏi gì nữa. Ta ở đây rồi.”'],
};

const diemTu = (x) => x.canhGioi * 4 + (x.tieuCanhGioi ?? 0);

// Trả lời đáp của nàng. Phần thưởng và hảo cảm chỉ tính một lần mỗi năm cho mỗi việc
function tuongTacThem(tt, ctx, viec, n, id, data, h) {
  const nv = ctx.run.nhanVat;
  const chonCau = (ds) => ds[Math.floor(ctx.rng.next() * ds.length)];
  const hon = diemTu(nv) - diemTu(n);
  const nam = Math.floor(ctx.run.nam);
  const moiNam = data.tyNam?.[viec] !== nam;
  const ghiNam = () => {
    data.tyNam = { ...data.tyNam, [viec]: nam };
    h.setData(data);
  };
  const camTinh = (x) => (n.haoCam = Math.max(-100, Math.min(100, n.haoCam + x)));
  const R = tt.core['kernel/realms'];

  if (viec === 'chi_giao') {
    if (hon <= 0) return chonCau(DAP_TY.chi_giao[1]);
    if (moiNam) { camTinh(6); ghiNam(); }
    return chonCau(DAP_TY.chi_giao[0]);
  }
  if (viec === 'thinh_giao') {
    if (hon > 0) return chonCau(DAP_TY.thinh_giao[1]);
    if (moiNam) {
      const can = R.tuViCan(nv.canhGioi, nv.tieuCanhGioi);
      nv.tuVi = Math.max(nv.tuVi, Math.min(can, nv.tuVi + Math.round(can * 0.1)));
      camTinh(2);
      ghiNam();
    }
    return chonCau(DAP_TY.thinh_giao[0]);
  }
  if (viec === 'ti_thi') {
    const thang = ctx.rng.next() < Math.max(0.05, Math.min(0.95, 0.4 + hon * 0.08));
    if (moiNam) { camTinh(thang ? 5 : 1); ghiNam(); }
    return `${chonCau(DAP_TY[thang ? 'thang' : 'thua'])} (${thang ? 'Bạn thắng' : 'Bạn thua'})`;
  }
  if (viec === 'uy_hiep') {
    const than = n.haoCam >= 100 || n.danhPhan === 'dao_lu';
    camTinh(-20);
    return chonCau(DAP_TY[than ? 'hiep_than' : hon > 0 ? 'hiep_manh' : 'hiep_yeu']);
  }
  if (viec === 'de_tu') {
    if (n.danhPhan === 'de_tu') return chonCau(DAP_TY.de_tu_roi);
    if (nv.canhGioi <= n.canhGioi || n.haoCam < 60 || n.danhPhan === 'dao_lu') return chonCau(DAP_TY.de_tu_chua);
    thuDeTu(tt, ctx, { id });
    return chonCau(DAP_TY.de_tu_nhan);
  }
  if (n.danhPhan === 'dao_lu') return chonCau(DAP_TY.lu_roi);
  if (n.haoCam < 80) return chonCau(DAP_TY.lu_chua);
  nguoiTinhDuyen(tt, ctx, id);
  if (!tt.core['character/npc'].datDanhPhan(ctx, id, 'dao_lu')) return chonCau(DAP_TY.lu_chua);
  return chonCau(DAP_TY.lu_nhan);
}

function mucTy(n) {
  if (n.haoCam < 0) return ['ghet', 'Căm ghét'];
  if (n.danhPhan === 'dao_lu') return ['dao_lu', 'Đạo lữ'];
  if (n.haoCam >= 100) return ['than', 'Tâm giao'];
  if (n.haoCam >= 50) return ['ban', 'Bằng hữu'];
  return ['la', n.haoCam < 20 ? 'Người lạ' : 'Mới quen'];
}

// Lịch sử chat của phiên này: [ai, lời]
const CHAT_TY = [];
const themChat = (ai, loi) => {
  CHAT_TY.push([ai, loi]);
  if (CHAT_TY.length > 30) CHAT_TY.shift();
};
// Gõ tự do: nhận ra chủ đề theo từ khóa, giọng điệu theo quan hệ. [từ khóa, câu khi còn xa cách, câu khi đã gần]
const CHU_DE_TY = [
  [/(mat|quy nhan|quy|linh di)/, ['“Đừng nhìn thẳng vào nó.”', '“Chuyện của con mắt này, biết càng ít càng sống lâu.”'], ['“Nó đang yên. Có ngươi ở đây, ta cũng dễ giữ nó hơn.”', '“Muốn nhìn thử không? Đùa thôi. Đừng.”']],
  [/(yeu|thich|thuong|nho em|nho nang|cuoi|dao lu)/, ['“Nói nhảm. Ngươi biết mình đang nói với ai không?”', '“Tình cảm là điểm yếu. Ta không định có thêm điểm yếu.”'], ['“…Nói lại lần nữa xem. Không, thôi, đừng nói.”', '“Ta không giỏi mấy lời đó. Nhưng ta sẽ không đi đâu.”']],
  [/(chao|hi|hello|xin chao)/, ['“Ừ.”', '“Chào xong rồi thì vào việc.”'], ['“Đến rồi à. Ngồi đi.”', '“Ta còn tưởng hôm nay ngươi quên đường.”']],
  [/(ten|la ai|nguoi la|tu dau|qua khu|que)/, ['“Dương. Còn lại không liên quan đến ngươi.”', '“Một nơi mà đêm nào cũng có người không trở về.”'], ['“Đại Xương. Ta từng phụ trách cả thành. Giờ chỉ còn nhớ vài gương mặt.”']],
  [/(giup|danh|giet|ke thu|cuu|boss)/, ['“Giúp ngươi thì ta được gì?”', '“Nói mục tiêu, nói lợi ích. Rồi ta cân nhắc.”'], ['“Chỉ tên đi. Phần còn lại để ta.”', '“Đi cùng thì đi. Đứng sau lưng ta.”']],
  [/(an|doi|uong|tra|ruou)/, ['“Ta không ăn đồ người lạ đưa.”'], ['“Trà nóng. Đừng cho đường.”', '“Được, ăn một chút. Ngươi trả.”']],
  [/(met|ngu|nghi|buon|kho)/, ['“Yếu lòng thì đừng để kẻ khác thấy.”'], ['“Ngủ đi. Ta canh. Dù sao ta cũng ít khi ngủ.”', '“Chưa chết thì còn làm lại được. Nghỉ một lát.”']],
  [/(xin loi|tha loi|sorry)/, ['“Lời xin lỗi không có giá trị giao dịch.”'], ['“Biết sai là được. Lần sau đừng để ta lo.”']],
];
const LA_TY = [['“Nói rõ hơn.”', '“Không hứng thú.”', '“…Rồi sao nữa?”'], ['“Ta đang nghe. Nói tiếp đi.”', '“Ngươi nghĩ nhiều quá đấy.”', '“Ừ. Ta nhớ rồi.”']];
function traLoiTy(n, cauHoi) {
  const muc = mucTy(n)[0];
  if (muc === 'ghet') return LOI_TY.ghet.tro_chuyen[CHAT_TY.length % 2];
  const gan = muc === 'la' ? 0 : 1;
  const chu = boDau(cauHoi);
  const trung = CHU_DE_TY.find(([re]) => new RegExp(`\\b${re.source}\\b`).test(chu));
  const kho = trung ? trung[1 + gan] : LA_TY[gan];
  return kho[CHAT_TY.length % kho.length];
}

function khungChatTy(tt, sauKhiDoi) {
  const lay = () => {
    const run = tt.state().run;
    return run?.npc?.[run.modData?.[ID]?.ty?.id];
  };
  const k = tao('div', { className: 'ctv-chat' });
  const ds = tao('div', { className: 'ctv-chat-ds' });
  const o = tao('input', { type: 'text', placeholder: 'Nói gì đó với nàng…', maxLength: 200 });
  const ve = () => {
    ds.replaceChildren(...(CHAT_TY.length ? CHAT_TY.map(([ai, loi]) => tao('div', { className: ai === 'ta' ? 'ta' : 'nang', textContent: loi })) : [tao('small', { textContent: 'Chưa nói chuyện gì. Chọn một câu hoặc gõ bên dưới.' })]));
    ds.scrollTop = ds.scrollHeight;
  };
  const gui = () => {
    const chu = o.value.trim();
    const n = lay();
    if (!chu || !n?.song) return;
    o.value = '';
    themChat('ta', chu);
    themChat('nang', traLoiTy(n, chu));
    ve();
  };
  // Giữ phím gõ trong ô, không để game hiểu là phím tắt
  o.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.isComposing) gui();
  };
  const hanhDong = (viec, cauTa) => {
    ketQua = '';
    tt.game.modAction(ID, 'ty_tt', { viec });
    if (ketQua) {
      themChat('ta', cauTa);
      themChat('nang', ketQua);
    }
    ve();
    sauKhiDoi?.();
  };
  const nhanh = tao('div', { className: 'ctv-hang-nut' },
    nutBam('💬 Trò chuyện', () => hanhDong('tro_chuyen', 'Dạo này nàng thế nào?')),
    nutBam('👁 Hỏi Quỷ Nhãn', () => hanhDong('hoi', 'Con mắt đó là gì?')),
    nutBam('🎁 Tặng quà', () => hanhDong('tang', '(Tặng 100.000 linh thạch)')),
    nutBam('📖 Chỉ giáo nàng', () => hanhDong('chi_giao', 'Để ta chỉ cho nàng vài chỗ.')),
    nutBam('🙏 Thỉnh giáo', () => hanhDong('thinh_giao', 'Xin nàng chỉ giáo.')),
    nutBam('⚔ Tỉ thí', () => hanhDong('ti_thi', 'Đánh một trận, điểm tới thì dừng.')),
    nutBam('💢 Uy hiếp', () => hanhDong('uy_hiep', 'Nghe lời, nếu không đừng trách.')),
    nutBam('🎓 Thu làm đệ tử', () => hanhDong('de_tu', 'Nàng có muốn bái ta làm thầy?')),
    nutBam('💞 Kết làm đạo lữ', () => hanhDong('dao_lu', 'Nàng có muốn cùng ta đi tiếp con đường này?')));
  k.append(ds, nhanh, tao('div', { className: 'ctv-chat-go' }, o, nutBam('Gửi', gui, true)));
  ve();
  return k;
}

function tuongTacTy(tt, ctx, { viec }, h) {
  const data = { ...(h.data() ?? {}) };
  let id = data.ty?.id;
  if (viec === 'goi') {
    if (ctx.run.npc[id]?.song) return;
    id = taoDuongTy(ctx, h);
    if (!ctx.run.npc[id]) loi(tt, 'Chưa mời được nàng sang.');
    data.ty = { buoc: 'gap', id };
    h.setData(data);
    ketQua = 'Cánh cổng mở ra. Quỷ Nhãn Dương Tỷ đã đến.';
    return;
  }
  const n = ctx.run.npc[id];
  if (!n?.song) loi(tt, 'Nàng chưa có mặt ở thế giới này.');
  if (viec === 'tang') {
    if ((ctx.run.nhanVat.linhThach ?? 0) < 100000) loi(tt, 'Cần 100.000 linh thạch.');
    tt.core['kernel/effects'].addStones(ctx, -100000);
    n.haoCam = Math.min(100, n.haoCam + 10);
    const c = LOI_TY[mucTy(n)[0]].tang;
    ketQua = c[Math.floor(ctx.rng.next() * c.length)];
  } else if (viec === 'moi') {
    if (n.haoCam < 20) loi(tt, 'Cần hảo cảm từ 20 để nàng chịu đi cùng.');
    const ds = (ctx.run.companions ?? []).filter((c) => c.npc !== id);
    if (ds.length >= 2) loi(tt, 'Đã đủ 2 người đi cùng.');
    ctx.run.companions = [...ds, { npc: id, den: ctx.run.nam + 5 }];
    ketQua = 'Nàng đồng ý đi cùng bạn 5 năm.';
  } else if (viec === 'tro_chuyen' || viec === 'hoi') {
    const cau = LOI_TY[mucTy(n)[0]][viec];
    data.tyDem = (data.tyDem ?? 0) + 1;
    h.setData(data);
    n.haoCam = Math.min(100, n.haoCam + (viec === 'hoi' ? 1 : 2));
    ketQua = cau[data.tyDem % cau.length];
  } else if (['chi_giao', 'thinh_giao', 'ti_thi', 'uy_hiep', 'de_tu', 'dao_lu'].includes(viec)) {
    ketQua = tuongTacThem(tt, ctx, viec, n, id, data, h);
  }
}

function ganAnhTrum(tt) {
  try {
    for (const [id, url] of Object.entries(ANH_TRUM)) tt.assets.set('enemy', id, url);
    tt.assets.set('portrait', `rieng.${KHOA_ANH_TY}`, ANH_MAT_TY);
  } catch (e) {
    console.warn(e);
  }
}
const TRAN = {
  duong_ty: 'ev.chinh_tu_vi_duong_ty',
  mat_na: 'ev.chinh_tu_vi_mat_na',
  duong_gian: 'ev.chinh_tu_vi_duong_gian',
  duong_gian_2: 'ev.chinh_tu_vi_duong_gian_2',
};

const KHOA_ANH_TY = 'chinh_tu_vi_ty';
function taoDuongTy(ctx, h) {
  try {
    const id = h.createNpc({ realm: 5, subRealm: 3, gender: 'nu', place: ctx.run.viTri, name: 'Dương Tỷ' });
    const n = ctx.run.npc[id];
    n.ten = 'Quỷ Nhãn Dương Tỷ';
    n.faceKey = KHOA_ANH_TY;
    // Nàng là người trưởng thành đã tu tới Hóa Thần
    if (ctx.run.nam - n.namSinh < 100) n.namSinh = Math.floor(ctx.run.nam) - 100;
    return id;
  } catch (e) {
    console.warn(e);
    return undefined;
  }
}

function xamNhap(tt, ctx, { viec, chon }, h) {
  const data = { ...(h.data() ?? {}) };
  const dg = { ...(data.dg ?? {}) };
  const nam = ctx.run.nam;
  if (viec === 'ty_npc') {
    if (data.ty?.buoc !== 'gap' || data.ty.id) return;
    const id = taoDuongTy(ctx, h);
    data.ty = { buoc: 'gap', id };
    return h.setData(data);
  }
  if (viec === 'ty') {
    if (!dg.buoc || data.ty?.buoc) return;
    data.ty = { buoc: 'gap', id: taoDuongTy(ctx, h) };
    if (chon === 'tro_chuyen') {
      tt.core['kernel/effects'].addStones(ctx, 20000);
      const cs = ctx.run.nhanVat.chiSo;
      cs.tam_ma = Math.max(0, cs.tam_ma - 5);
      ketQua = 'Nàng kể về một thế giới nơi lệ quỷ tràn ngập, để lại 20.000 linh thạch làm quà rồi ở lại quan sát. Tâm ma của bạn giảm 5.';
    } else ketQua = 'Nàng nhìn bạn một lúc rồi quay đi. Nàng vẫn còn ở thế giới này.';
    return h.setData(data);
  }
  if (viec === 'cong' && !dg.buoc) {
    if (chon === 'kiem_tra') {
      tt.core['kernel/effects'].addStones(ctx, 5000);
      ctx.run.nhanVat.chiSo.tam_ma += 3;
      ketQua = 'Bạn lại gần kiểm tra: nhặt được 5.000 linh thạch, nhưng âm khí làm tâm ma tăng 3. Có thứ gì đó đang tìm đường sang.';
    } else if (chon === 'canh_bao') {
      tt.core['kernel/effects'].addStones(ctx, 2000);
      ketQua = 'Bạn báo cho các tông môn và được tạ 2.000 linh thạch. Ít người tin.';
    } else ketQua = 'Bạn chưa đủ năng lực nên rút lui. Cánh cổng vẫn ở đó.';
    Object.assign(dg, { buoc: 'cho_diet', nam: nam + 50 });
    data.ty = { nam: nam + 10 };
  } else if (viec === 'diet' && dg.buoc === 'cho_diet' && nam >= dg.nam) {
    const cua = ctx.run.nhanVat.tongMon?.slot;
    const ds = tt.core['world/faction_life'].listGreatSects(ctx).filter((x) => x !== cua);
    if (!ds.length) dg.nam = nam + 10;
    else {
      const slot = ds[Math.floor(ctx.rng.next() * ds.length)];
      let ten = slot;
      try {
        ten = tt.core['world/place_name'].tenNoi(ctx, ctx.run, slot) || slot;
      } catch (e) {
        console.warn(e);
      }
      try {
        tt.core['world/the_gioi'].wipeOutPlace(ctx, slot, false);
        tt.core['world/faction'].addSectNews(ctx, slot, `${ten} bị một cánh cổng lạ nuốt chửng, cả tông bị diệt.`);
      } catch (e) {
        console.warn(e);
      }
      Object.assign(dg, { buoc: 'boss', slot, ten });
      ketQua = `Tin dữ truyền khắp nơi: một cánh cổng mở ra giữa ${ten}, cả tông bị diệt trong một đêm. Hãy đến ${ten} nếu bạn dám.`;
    }
  } else if (viec === 've' && dg.buoc === 'cho_ve' && nam >= dg.nam) {
    dg.buoc = 'boss2';
    ketQua = `Sáu mươi năm đã qua. Dương Tiễn xuất hiện tại ${dg.ten}, tu vi Độ Kiếp viên mãn.`;
  }
  data.dg = dg;
  h.setData(data);
}

// Gọi mỗi 2 giây. Trả true khi vừa xử lý một bước của chuỗi xâm nhập
function xetXamNhap(tt, run) {
  if (run.tran || document.getElementById('ctv-ky')) return true;
  const data = run.modData?.[ID];
  if (!data?.kyMoc || data.chuKy !== CHU_KY) return false;
  const dg = data.dg ?? {};
  const lam = (args) => {
    ketQua = '';
    tt.game.modAction(ID, 'xam_nhap', args);
    return ketQua;
  };
  const bang = (tieuDe, chu) => {
    const k = hop(dich(tieuDe));
    k.h.id = 'ctv-ky';
    k.chu(dich(chu));
    return k;
  };
  const xong = (tieuDe, chu) => {
    const k = bang(tieuDe, chu);
    k.nut(dich('Tiếp tục'), k.dong);
  };
  // Cánh cổng hiện ra 100 năm trước kỳ của Kẻ Che Mặt Nạ
  if (!dg.buoc && run.nam >= data.kyMoc - 100) {
    const k = bang('🌀 Cánh cổng kỳ lạ', 'Một tiếng nói vang khắp trời đất: "Thế giới này đang bị xâm nhập. Những thế lực lạ đang dần đổ bộ."');
    for (const [chon, chu] of [['kiem_tra', 'Tiếp nhận, lại gần kiểm tra'], ['rut_lui', 'Chưa đủ năng lực, rút lui'], ['canh_bao', 'Báo cho các tông môn']]) {
      k.nut(dich(chu), () => {
        k.dong();
        const kq = lam({ viec: 'cong', chon });
        if (kq) xong('Kết cục', kq);
      });
    }
    return true;
  }
  // Sau cánh cổng đầu tiên: một người từ thế giới song song bị triệu hồi sang
  const ty = data.ty ?? {};
  if (ty.buoc === 'gap' && !('id' in ty)) {
    lam({ viec: 'ty_npc' });
    return true;
  }
  if (dg.buoc && !ty.buoc && run.nam >= (ty.nam ?? run.nam)) {
    const k = bang('🌀 Triệu hồi từ thế giới song song', 'Cánh cổng lại sáng lên. Một cô gái bước ra, giữa trán là con mắt đỏ. Nàng tự xưng là Quỷ Nhãn Dương Tỷ, tu vi Hóa Thần viên mãn.');
    ganAnhTrum(tt);
    k.h.append(tao('img', { src: ANH_TRUM[TRAN_DICH.duong_ty], alt: '', style: 'max-width:100%;max-height:240px;align-self:center;border-radius:10px' }));
    const xuLy = (chon) => {
      k.dong();
      const kq = lam({ viec: 'ty', chon });
      if (kq) xong('Kết cục', kq);
      return kq;
    };
    k.nut(dich('Trò chuyện với nàng'), () => xuLy('tro_chuyen'));
    k.nut(dich('Lặng lẽ rời đi'), () => xuLy('roi_di'));
    k.nut(dich('Ra tay (mạnh gấp 5 lần Dương Gian, bại trận có thể mất mạng)'), () => {
      k.dong();
      if (lam({ viec: 'ty', chon: 'ra_tay' })) moTranMatNa(tt, 'duong_ty');
    });
    return true;
  }
  if ((dg.buoc === 'cho_diet' || dg.buoc === 'cho_ve') && run.nam >= dg.nam) {
    const kq = lam({ viec: dg.buoc === 'cho_diet' ? 'diet' : 've' });
    if (kq) xong('📜 Tin truyền khắp nơi', kq);
    return true;
  }
  // Đến nơi thì gặp trùm; bấm lui thì lần sau quay lại mới hỏi tiếp
  const tran = dg.buoc === 'boss' ? 'duong_gian' : dg.buoc === 'boss2' ? 'duong_gian_2' : '';
  if (!tran || run.viTri !== dg.slot) {
    daGapTrum = '';
    return false;
  }
  if (daGapTrum === tran) return false;
  daGapTrum = tran;
  const k = bang(tran === 'duong_gian' ? '👁 Quỷ Nhãn Dương Gian' : '👁 Dương Tiễn', tran === 'duong_gian' ? 'Đại trùm Hóa Thần viên mãn đứng giữa phế tích. Sức mạnh gấp 5 lần Kẻ Che Mặt Nạ.' : 'Đại trùm Độ Kiếp viên mãn đã xuất hiện.');
  ganAnhTrum(tt);
  k.h.append(tao('img', { src: ANH_TRUM[TRAN_DICH[tran]], alt: '', style: 'max-width:100%;max-height:220px;align-self:center;border-radius:10px' }));
  k.nut(dich('Khiêu chiến (bại trận có thể mất mạng)'), () => {
    k.dong();
    moTranMatNa(tt, tran);
  });
  k.nut(dich('Tạm lui'), k.dong);
  return true;
}
let daGapTrum = '';

// ——— Triều đình: chỉ dùng hoàng tộc, người trong cung và quốc sử có sẵn của game ———
const CHUC_CUNG = { leader: 'Hoàng đế', vice_leader: 'Thái tử', guardian: 'Quốc sư', elder: 'Cung phụng', core_disciple: 'Hoàng tử', inner_disciple: 'Cấm vệ' };
const THU_TU_CHUC = Object.keys(CHUC_CUNG);
const thuLay = (fn, neu) => {
  try {
    return fn() ?? neu;
  } catch (e) {
    console.warn(e);
    return neu;
  }
};
const nguoiTrongCung = (tt, ctx, key) =>
  thuLay(() => tt.core['world/faction'].factionMembers(ctx, key), [])
    .slice()
    .sort((a, b) => THU_TU_CHUC.indexOf(a.rank) - THU_TU_CHUC.indexOf(b.rank));

// Gặp người trong cung: người chưa thành NPC thì game dựng họ thành người thật
function gapNguoiCung(tt, ctx, key, seat) {
  const m = tt.core['world/faction'].factionMembers(ctx, key).find((x) => x.seat === seat);
  const id = m?.npcId ?? tt.core['world/faction'].materializeMember(ctx, key, seat);
  const n = ctx.run.npc[id];
  if (n) delete n.chuaGap;
  return n ? id : undefined;
}

function trieuDinh(tt, ctx, a) {
  if (a.viec === 'gap') {
    if (!gapNguoiCung(tt, ctx, a.key, a.seat)) loi(tt, 'Chưa gặp được người này.');
    ketQua = 'Đã làm quen. Giờ bạn có thể tương tác với người này.';
  } else if (a.viec === 'ca_trieu') {
    let so = 0;
    for (const m of tt.core['world/faction'].factionMembers(ctx, a.key)) {
      const id = gapNguoiCung(tt, ctx, a.key, m.seat);
      const n = id && ctx.run.npc[id];
      if (!n?.song) continue;
      n.haoCam = Math.min(100, n.haoCam + 10);
      so++;
    }
    ketQua = `Đã tăng 10 hảo cảm với ${so} người trong cung.`;
  }
}

// Chỉnh hảo cảm cho một hoặc nhiều người
function quanHeNhieu(tt, ctx, { ids, kieu, so }) {
  let dem = 0;
  for (const id of ids ?? []) {
    const n = ctx.run.npc[id];
    if (!n?.song) continue;
    n.haoCam = Math.max(-100, Math.min(100, kieu === 'dat' ? Number(so) : n.haoCam + Number(so)));
    dem++;
  }
  ketQua = `Đã chỉnh hảo cảm của ${dem} người.`;
}

// Hàng nút cho một người quen
function nutNguoi(tt, id, xong) {
  const lam = (viec, args) => {
    ketQua = '';
    tt.game.modAction(ID, viec, args);
    if (ketQua) bao(tt, ketQua);
    xong();
  };
  return tao('div', { className: 'ctv-nut3' },
    nutBam('♥ +10', () => lam('qh', { ids: [id], kieu: 'cong', so: 10 })),
    nutBam('♥ −10', () => lam('qh', { ids: [id], kieu: 'cong', so: -10 })),
    nutBam('♥ Tối đa', () => lam('qh', { ids: [id], kieu: 'dat', so: 100 })),
    nutBam('Kết giao', () => lam('ket_giao', { id })),
    nutBam('Thu đệ tử', () => lam('thu_de_tu', { id })),
    nutBam('Lên 1 tầng', () => lam('tang_npc', { id, kieu: 'tang' })));
}

function veTrieu(tt) {
  const k = tao('div', { className: 'ctv-page' });
  const chon = tao('select');
  const than = tao('div', { className: 'ctv-page' });
  k.append(chon, than);
  let muc = 0;
  let mo = '';
  let cu = '';
  let daChon = false;
  const lamLai = () => {
    cu = '';
    ve();
  };
  const lam = (args) => {
    ketQua = '';
    tt.game.modAction(ID, 'trieu', args);
    if (ketQua) bao(tt, ketQua);
    lamLai();
  };
  const ve = () => {
    const run = tt.state().run;
    k.hidden = !run;
    if (!run) return;
    const ctx = tt.game.readCtx();
    const royal = tt.core['world/royal'];
    const keys = thuLay(() => royal.royalKeys(run), []);
    chon.hidden = !keys.length;
    if (!keys.length) {
      cu = '';
      return void than.replaceChildren(tao('div', { className: 'ctv-the', textContent: 'Kiếp này game chưa có hoàng tộc nào thức dậy. Hãy ghé một kinh đô trong game.' }));
    }
    const tom = (key) => thuLay(() => royal.royalSummary(ctx, key), null);
    const tenTrieu = (key) => tom(key)?.dynasty ?? run.factionOverlay?.[key]?.name ?? key;
    if (chon.options.length !== keys.length) {
      const truoc = chon.value;
      chon.replaceChildren(...keys.map((x) => new Option(tenTrieu(x), x)));
      if (truoc) chon.value = truoc;
    }
    // Đang đứng ở kinh đô nào thì chọn sẵn triều đó
    if (!daChon) {
      daChon = true;
      const o = thuLay(() => royal.royalOfPlace(ctx, run.viTri), null);
      if (o) chon.value = o;
    }
    const key = chon.value;
    const doi = run.factionLive?.[key];
    const ds = nguoiTrongCung(tt, ctx, key);
    const moi = JSON.stringify([key, muc, mo, Math.floor(run.nam), doi?.annals?.length, ds.map((m) => [m.seat, m.npcId, run.npc[m.npcId]?.haoCam, run.npc[m.npcId]?.canhGioi])]);
    if (moi === cu) return;
    cu = moi;
    const s = tom(key);
    const the = thuLay(() => tt.core['world/faction_life'].tierName(doi.tier), '');
    const dong = (ten, gt) => (gt ? tao('div', { className: 'ctv-dong' }, tao('span', { textContent: ten }), tao('b', { textContent: gt })) : '');
    const dau = tao('div', { className: 'ctv-the' },
      tao('h4', { textContent: tenTrieu(key) }),
      dong('Năm thứ', s?.year && String(s.year)),
      dong('Thế', the),
      dong('Hộ quốc', s?.protector && `${s.protector.name} (${s.protector.levelName})`),
      dong('Quốc sư', s?.preceptor && (s.preceptor.player ? 'Bạn' : s.preceptor.name)),
      run.guestPosts?.[key] ? tao('small', { textContent: '✓ Bạn là cung phụng của triều này' }) : '');
    const thanh = tao('div', { className: 'ctv-seg ctv-loc' }, ...['Triều thần', 'Quốc sử'].map((t, i) => {
      const b = tao('button', { type: 'button', textContent: t, onclick: () => { muc = i; lamLai(); } });
      b.setAttribute('aria-pressed', String(muc === i));
      return b;
    }));
    let noi;
    if (muc === 1) {
      noi = [...(doi?.annals ?? [])].sort((a, b) => b[0] - a[0]).map((a) =>
        tao('div', { className: 'ctv-su' }, tao('b', { textContent: `Năm ${a[0]}` }), tao('span', { textContent: thuLay(() => tt.core['world/faction_annals'].annalText(ctx, key, a), a[1]) })));
      if (!noi.length) noi = [tao('div', { className: 'ctv-the', textContent: 'Quốc sử chưa ghi gì.' })];
    } else {
      const R = tt.core['kernel/realms'];
      const nu = thuLay(() => tt.core['balance/faction'].ROYAL_CORE_FEMALE_TITLE, 'Công chúa');
      noi = ds.map((m) => {
        const n = m.npcId ? run.npc[m.npcId] : null;
        const x = m.virtual;
        const ten = n?.ten ?? x?.name ?? '?';
        const chuc = m.rank === 'core_disciple' && (n?.gioiTinh ?? x?.gender) === 'nu' ? nu : CHUC_CUNG[m.rank] ?? m.rank;
        const canh = n ? R.tenCanhGioi(n.canhGioi, n.tieuCanhGioi) : x ? R.tenCanhGioi(x.realm, x.stage) : '';
        const dauDong = tao('button', { type: 'button', className: 'ctv-nguoi', onclick: () => { mo = mo === m.seat ? '' : m.seat; lamLai(); } },
          tao('b', { textContent: ten }), tao('small', { textContent: `${chuc} · ${canh}${n ? ` · ♥ ${n.haoCam}` : ''}${n && !n.song ? ' · đã khuất' : ''}` }));
        dauDong.setAttribute('aria-expanded', String(mo === m.seat));
        const the_ = tao('div', { className: 'ctv-the ctv-gon' }, dauDong);
        if (mo === m.seat) the_.append(n ? (n.song ? nutNguoi(tt, m.npcId, lamLai) : '') : nutBam('Làm quen', () => lam({ viec: 'gap', key, seat: m.seat }), true));
        return the_;
      });
      noi.unshift(tao('div', { className: 'ctv-hang-nut' }, nutBam(`Cả triều +10 hảo cảm (${ds.length} người)`, () => lam({ viec: 'ca_trieu', key }), true)));
    }
    than.replaceChildren(dau, thanh, ...noi);
  };
  chon.onchange = lamLai;
  return { khung: k, ve };
}

// ——— Nhân mạch: danh sách người quen ———
const NHOM_QUEN = [
  ['Tất cả', () => true],
  ['Bằng hữu', (n) => n.danhPhan === 'bang_huu'],
  ['Đạo lữ', (n) => n.danhPhan === 'dao_lu'],
  ['Đệ tử', (n) => n.danhPhan === 'de_tu'],
  ['Sư phụ', (n) => n.danhPhan === 'su_phu'],
  ['Gia đình', (n, qh) => /^(Con|Cháu|Chắt|Cha|Mẹ|Anh|Chị|Em|Vợ|Chồng|Ông|Bà)/.test(qh)],
  ['Thân thiết', (n) => n.haoCam >= 50],
  ['Thù ghét', (n) => n.haoCam < 0],
];

function veQuen(tt) {
  const k = tao('div', { className: 'ctv-page' });
  const tim = tao('input', { type: 'text', placeholder: 'Tìm tên hoặc quan hệ' });
  tim.onkeydown = (e) => e.stopPropagation();
  const loc = tao('div', { className: 'ctv-loc' });
  const ds = tao('div', { className: 'ctv-page' });
  k.append(tim, loc, ds);
  let nhom = 0;
  let mo = '';
  let cu = '';
  let soHien = 30;
  const lamLai = () => {
    cu = '';
    ve();
  };
  const ve = () => {
    const run = tt.state().run;
    k.hidden = !run;
    if (!run) return;
    const bang = bangQuanHe(tt);
    const tat = Object.entries(run.npc).filter(([, n]) => n.song && !n.chuaGap).map(([id, n]) => [id, n, quanHe(tt, bang, id, n)]);
    const moi = JSON.stringify([nhom, mo, soHien, tim.value, tat.map(([id, n, q]) => [id, q, n.haoCam, n.canhGioi, n.tieuCanhGioi])]);
    if (moi === cu) return;
    cu = moi;
    loc.replaceChildren(...NHOM_QUEN.map(([ten, f], i) => {
      const b = tao('button', { type: 'button', textContent: `${ten} ${tat.filter(([, n, q]) => f(n, q)).length}`, onclick: () => { nhom = i; soHien = 30; lamLai(); } });
      b.setAttribute('aria-pressed', String(nhom === i));
      return b;
    }));
    const chu = boDau(tim.value.trim());
    const hien = tat.filter(([, n, q]) => NHOM_QUEN[nhom][1](n, q) && boDau(`${n.ten} ${q}`).includes(chu)).sort((a, b) => b[1].haoCam - a[1].haoCam);
    const ca = (so, kieu) => {
      ketQua = '';
      tt.game.modAction(ID, 'qh', { ids: hien.map(([id]) => id), kieu, so });
      if (ketQua) bao(tt, ketQua);
      lamLai();
    };
    const R = tt.core['kernel/realms'];
    ds.replaceChildren(
      ...(hien.length ? [tao('div', { className: 'ctv-hang-nut' }, nutBam(`Cả nhóm +10 (${hien.length})`, () => ca(10, 'cong'), true), nutBam('Cả nhóm tối đa', () => ca(100, 'dat')))] : [tao('div', { className: 'ctv-the', textContent: 'Không có ai trong nhóm này.' })]),
      ...hien.slice(0, soHien).map(([id, n, q]) => {
        const vach = tao('i');
        vach.style.width = `${Math.max(0, n.haoCam)}%`;
        const dau = tao('button', { type: 'button', className: 'ctv-nguoi', onclick: () => { mo = mo === id ? '' : id; lamLai(); } },
          tao('b', { textContent: n.ten }), tao('small', { textContent: `${q} · ${R.tenCanhGioi(n.canhGioi, n.tieuCanhGioi)} · ♥ ${n.haoCam}` }));
        dau.setAttribute('aria-expanded', String(mo === id));
        const the = tao('div', { className: 'ctv-the ctv-gon' }, dau, tao('div', { className: 'ctv-thanh' }, vach));
        if (mo === id) the.append(nutNguoi(tt, id, lamLai));
        return the;
      }),
      ...(hien.length > soHien ? [nutBam('Xem thêm ▼', () => { soHien += 30; lamLai(); })] : []),
    );
  };
  tim.oninput = ve;
  return { khung: k, ve };
}

// ——— Hồ sơ nhân vật ———
function veHoSo(tt) {
  const k = tao('div', { className: 'ctv-page' });
  const chon = tao('select');
  const o = boChon(tt, chon);
  const than = tao('div', { className: 'ctv-page' });
  k.append(chon, o.khung, than);
  let dau = '';
  let cu = '';
  const dong = (ten, gt) => (gt === undefined || gt === null || gt === '' ? null : tao('div', { className: 'ctv-dong' }, tao('span', { textContent: ten }), tao('b', { textContent: String(gt) })));
  const the = (ten, ...con) => tao('div', { className: 'ctv-the' }, tao('h5', { textContent: ten }), ...con.filter(Boolean));
  const thu = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const ve = () => {
    const run = tt.state().run;
    k.hidden = !run;
    if (!run) return;
    const ds = Object.entries(run.npc).filter(([, n]) => !n.chuaGap).sort((a, b) => a[1].ten.localeCompare(b[1].ten, 'vi'));
    const moi = ds.map(([id, n]) => id + n.ten).join();
    if (moi !== dau || !chon.options.length) {
      dau = moi;
      const truoc = chon.value;
      chon.replaceChildren(new Option('Bản thân', ''), ...ds.map(([id, n]) => new Option(n.ten, id)));
      chon.value = ds.some(([id]) => id === truoc) ? truoc : '';
    }
    o.ve();
    const id = chon.value;
    const x = id ? run.npc[id] : run.nhanVat;
    if (!x) return;
    const R = tt.core['kernel/realms'];
    const data = run.modData?.[ID] ?? {};
    const can = R.tuViCan(x.canhGioi, x.tieuCanhGioi);
    const chuKy = JSON.stringify([id, x, Math.floor(run.nam), data.thienMon, run.companions]);
    if (chuKy === cu) return;
    cu = chuKy;
    const tuoi = thu(() => (x.namSinh != null ? Math.floor((x.namMat ?? run.nam) - x.namSinh) : null));
    const tho = id ? thu(() => tt.core['character/npc_items'].npcLifespan(x)) : null;
    const lc = thu(() => (id ? x.spiritRoot : x.linhCan));
    const phamLc = thu(() => tt.core['character/linh_can'].linhCanDef(tt.content, lc.pham).ten) ?? lc?.pham;
    const thanh = tao('i');
    thanh.style.width = `${Math.min(100, (x.tuVi / (can || 1)) * 100)}%`;
    than.replaceChildren(
      tao('div', { className: 'ctv-cung' },
        tao('b', { textContent: id ? x.ten : x.ten ?? 'Bản thân' }),
        tao('span', { className: 'ctv-huy', textContent: R.tenCanhGioi(x.canhGioi, x.tieuCanhGioi) }),
        tao('small', { textContent: id ? `${quanHe(tt, bangQuanHe(tt), id, x)}${x.song ? '' : ' · đã khuất'}` : 'Nhân vật của bạn' })),
      the('Tu luyện',
        dong('Tu vi', `${Math.floor(x.tuVi).toLocaleString('vi-VN')} / ${can.toLocaleString('vi-VN')}`),
        tao('div', { className: 'ctv-thanh' }, thanh),
        dong('Phẩm linh căn', phamLc),
        dong('Hệ', lc?.he?.join(', ')),
        id ? dong('Đột phá', thu(() => tiLeHienTai(tt, run, id).split(': ').slice(1).join(': '))) : dong('Khí huyết tối đa', thu(() => khiHuyet(tt).toLocaleString('vi-VN'))),
        dong('Đường trên Hóa Thần', daMo(run, id) ? 'Đã mở' : 'Chưa mở')),
      the('Thân thế',
        dong('Giới tính', x.gioiTinh === 'nu' ? 'Nữ' : x.gioiTinh === 'nam' ? 'Nam' : null),
        dong('Tuổi', tuoi),
        dong('Thọ nguyên', tho),
        id ? dong('Hảo cảm', x.haoCam) : dong('Tâm ma', x.chiSo?.tam_ma),
        id ? null : dong('Linh thạch', x.linhThach?.toLocaleString('vi-VN')),
        id ? dong('Đồng hành', dsDongHanh(run).includes(id) ? 'Đang đi cùng' : null) : null),
    );
  };
  chon.onchange = ve;
  return { khung: k, ve };
}

// ——— Trận đánh thật với các trùm ———
const dsDongHanh = (run) => (run.companions ?? []).map((c) => c.npc);
const tuoiCua = (run, n) => Math.floor(run.nam - n.namSinh);

// Rủ tối đa 2 người đi cùng 5 năm (đúng giới hạn đồng hành của game)
function ruDiCung(tt, ctx, { ids }) {
  const chon = [...new Set((ids ?? []).filter(Boolean))];
  if (chon.length > 2) loi(tt, 'Chỉ rủ được 2 người.');
  for (const id of chon) {
    const n = ctx.run.npc[id];
    if (!n?.song) loi(tt, 'Không tìm thấy người này.');
    if (tuoiCua(ctx.run, n) < 18) loi(tt, 'Người đi đánh trùm phải đủ 18 tuổi.');
  }
  if (chon.length) ctx.run.companions = chon.map((npc) => ({ npc, den: ctx.run.nam + 5 }));
  else delete ctx.run.companions;
  ketQua = chon.length ? `Đã rủ ${chon.length} người đi cùng trong 5 năm.` : 'Bạn sẽ đi một mình.';
}

function danhMatNa(tt, ctx, args, h) {
  const tran = args?.tran ?? 'mat_na';
  const ngay = !!args?.ngay; // gặp ngay: không đòi cốt truyện hay địa điểm
  if (ngay) {
  } else if (tran === 'duong_ty') {
    if (h.data()?.ty?.buoc !== 'gap') loi(tt, 'Chưa gặp được Dương Tỷ.');
  } else if (tran !== 'mat_na') {
    const dg = h.data()?.dg;
    const dung = dg?.buoc === 'boss' ? 'duong_gian' : dg?.buoc === 'boss2' ? 'duong_gian_2' : '';
    if (tran !== dung || ctx.run.viTri !== dg.slot) loi(tt, 'Bạn chưa ở nơi có trùm.');
  }
  if (ctx.run.tran) loi(tt, 'Đang trong một trận đấu.');
  const data = { ...(h.data() ?? {}) };
  if (tran === 'duong_ty' && ctx.run.companions) ctx.run.companions = ctx.run.companions.filter((c) => c.npc !== data.ty?.id);
  data.dangDau = { tran, ban: dsDongHanh(ctx.run) };
  // Đánh ngay là trận thêm: đánh xong cốt truyện trở lại như cũ
  if (ngay && tran !== 'mat_na') data.dangDau.ngay = true;
  h.setData(data);
  // Lỗi mở trận được bắt lại để game không tắt mod
  try {
    h.openEncounter(TRAN[tran], {});
  } catch (e) {
    console.warn(e);
    loi(tt, 'Chưa mở được trận. Hãy đóng sự kiện đang mở rồi thử lại.');
  }
  ketQua = 'ok';
}

function ketMatNa(tt, ctx, { result }, h) {
  const data = { ...(h.data() ?? {}) };
  const dau = data.dangDau;
  if (!dau) return;
  delete data.dangDau;
  if (dau.ngay) {
    const thuong = { duong_ty: 1000000, duong_gian: 100000, duong_gian_2: 500000 }[dau.tran] ?? 0;
    if (result === 'win') tt.core['kernel/effects'].addStones(ctx, thuong);
    ketQua = result === 'win' ? `Thắng trận, nhận ${thuong.toLocaleString('vi-VN')} linh thạch.` : result === 'flee' ? 'Bạn đã rút lui.' : 'Bạn đã bại trận.';
    return h.setData(data);
  }
  if (dau.tran === 'duong_ty') {
    if (result !== 'win') ketQua = result === 'flee' ? 'Bạn rút lui. Nàng không đuổi theo.' : 'Bạn đã bại trận.';
    else {
      const n = ctx.run.npc[data.ty?.id];
      if (n) n.haoCam = -50;
      data.ty = { buoc: 'thang', id: data.ty?.id };
      tt.core['kernel/effects'].addStones(ctx, 1000000);
      ketQua = 'Quỷ Nhãn Dương Tỷ bị đánh lui về thế giới của nàng. Bạn nhận 1.000.000 linh thạch.';
    }
    return h.setData(data);
  }
  if (dau.tran && dau.tran !== 'mat_na') {
    if (result !== 'win') ketQua = result === 'flee' ? 'Bạn rút lui. Đại trùm vẫn ở đó.' : 'Bạn đã bại trận.';
    else if (dau.tran === 'duong_gian') {
      data.dg = { ...data.dg, buoc: 'cho_ve', nam: ctx.run.nam + 60 };
      tt.core['kernel/effects'].addStones(ctx, 100000);
      ketQua = 'Dương Gian ngã xuống, nhận 100.000 linh thạch. Con mắt đỏ chưa khép: 60 năm sau sẽ có Dương Tiễn xuất hiện.';
    } else {
      data.dg = { ...data.dg, buoc: 'xong' };
      tt.core['kernel/effects'].addStones(ctx, 500000);
      ketQua = 'Chín tầng quỷ vực sụp đổ. Cuộc xâm nhập chấm dứt, bạn nhận 500.000 linh thạch.';
    }
    return h.setData(data);
  }
  if (result === 'win') {
    const R = tt.core['kernel/realms'];
    const nv = ctx.run.nhanVat;
    const ds = new Set(data.thienMon ?? []);
    const moi = [];
    // Bản thân: phải từ Hóa Thần viên mãn trở lên
    if (nv.canhGioi > 5 || duDieuKien(tt, nv)) ds.add('player');
    for (const id of dau.ban) {
      const n = ctx.run.npc[id];
      if (n?.song && !ds.has(id)) {
        ds.add(id);
        moi.push(n.ten);
      }
    }
    data.thienMon = [...ds];
    data.thangMatNa = (data.thangMatNa ?? 0) + 1;
    tt.core['kernel/effects'].addStones(ctx, 20000);
    ketQua = [
      'Kẻ che mặt nạ tan vỡ thành trăm hình. Bạn nhận 20.000 linh thạch.',
      ds.has('player') ? 'Đường trên Hóa Thần của bạn đã mở.' : 'Bạn chưa tới Hóa Thần viên mãn nên đường của bạn chưa mở.',
      moi.length ? `Mở đường cho: ${moi.join(', ')}.` : '',
    ].filter(Boolean).join('\n');
  } else ketQua = result === 'flee' ? 'Bạn rút lui. Hắn vẫn còn đó.' : 'Bạn đã bại trận.';
  h.setData(data);
}

// Ước lượng thô theo cảnh giới, khí huyết và người đi cùng. Kết quả thật do trận đấu quyết định.
function uocLuong(tt, run) {
  const nv = run.nhanVat;
  const goc = [1, 1, 2, 3, 6, 10, 45, 65, 80, 90];
  let p = goc[nv.canhGioi] ?? 90;
  if (duDieuKien(tt, nv)) p = 18;
  else if (nv.canhGioi >= 5) p += nv.tieuCanhGioi * 2;
  const hp = Number(khiHuyet(tt)) || 0;
  if (hp > 0) p += Math.max(-8, Math.min(12, Math.round(4 * Math.log10(hp / (100 * 3 ** nv.canhGioi)))));
  for (const id of dsDongHanh(run)) {
    const n = run.npc[id];
    if (n?.song) p += n.canhGioi > 5 ? 20 : n.canhGioi === 5 ? 12 : n.canhGioi === 4 ? 6 : 2;
  }
  return Math.max(1, Math.min(95, p));
}

function moTranMatNa(tt, tran = 'mat_na', ngay = false) {
  ganAnhTrum(tt);
  ketQua = '';
  tt.game.modAction(ID, 'mat_na_danh', { tran, ngay });
  if (!ketQua) return;
  // Ẩn bảng nổi để thấy màn chiến đấu
  document.getElementById('ctv-cua-so')?.style.setProperty('display', 'none');
}

function veMatNa(tt) {
  const k = tao('div', { className: 'ctv-page' });
  const chon = [tao('select'), tao('select')];
  const ru = nutBam('Rủ đi cùng', () => {
    ketQua = '';
    tt.game.modAction(ID, 'mat_na_ru', { ids: chon.map((x) => x.value) });
    if (ketQua) bao(tt, ketQua);
    ve();
  });
  const dong = tao('div', { className: 'ctv-the' },
    tao('h5', { textContent: 'Đội hình' }),
    tao('div', { className: 'ctv-o2' }, nhanCho('Người đi cùng 1', chon[0]), nhanCho('Người đi cùng 2', chon[1])), ru);
  const ds = tao('div', { className: 'ctv-page' });
  k.append(dong, ds);

  const moTab = {}; // thẻ trùm nào đang mở mục gì
  let loiNang = '“…”';
  const lamTy = (viec) => {
    ketQua = '';
    tt.game.modAction(ID, 'ty_tt', { viec });
    if (ketQua) {
      if (ketQua.startsWith('“')) loiNang = ketQua;
      else bao(tt, ketQua);
    }
    cuTin = '';
    ve();
  };
  const thongTin = (khoa) => tao('div', { className: 'ctv-bang' }, ...TIN_TRUM[khoa].map(([t, nd]) =>
    tao('section', {}, tao('h6', { textContent: t }), tao('p', { textContent: nd }))));
  const tuongTac = () => {
    const run = tt.state().run;
    const n = run.npc[run.modData?.[ID]?.ty?.id];
    if (!n?.song)
      return tao('div', { className: 'ctv-bang ctv-giua' },
        tao('p', { textContent: 'Nàng vẫn ở thế giới bên kia cánh cổng.' }),
        nutBam('🌀 Mời nàng sang', () => lamTy('goi'), true));
    const hc = Math.max(0, Math.min(100, n.haoCam));
    const muc = mucTy(n)[1];
    const vach = tao('i');
    vach.style.width = `${hc}%`;
    const diCung = dsDongHanh(run).includes(run.modData[ID].ty.id);
    const o = (hinh, ten, phu, viec, tat) => {
      const nut = tao('button', { type: 'button', className: 'ctv-o-tt', disabled: !!tat, onclick: () => lamTy(viec) },
        tao('span', { textContent: hinh }), tao('b', { textContent: ten }), tao('small', { textContent: phu }));
      return nut;
    };
    const thanhHc = tao('div', { className: 'ctv-hc' });
    const capNhat = () => {
      const m = lay();
      if (!m) return;
      vach.style.width = `${Math.max(0, Math.min(100, m.haoCam))}%`;
      thanhHc.replaceChildren(tao('b', { textContent: `♥ ${mucTy(m)[1]}` }), tao('span', { textContent: `${m.haoCam}/100` }));
    };
    const lay = () => tt.state().run.npc[tt.state().run.modData?.[ID]?.ty?.id];
    capNhat();
    return tao('div', { className: 'ctv-bang' }, thanhHc, tao('div', { className: 'ctv-hc-vach' }, vach), khungChatTy(tt, capNhat),
      tao('div', { className: 'ctv-hang-nut' }, nutBam(diCung ? '🤝 Đang đi cùng' : '🤝 Mời đi cùng (hảo cảm 20)', () => lamTy('moi'), true)));
  };

  const the = ({ ten, anh, mo, trang, tran, goi }) => {
    const khoa = goi ?? 'mat_na';
    const xacNhan = (chu, dich, them) => nutBam(chu, (e) => {
      if (e.target.dataset.hoi) return moTranMatNa(tt, dich, them);
      e.target.dataset.hoi = '1';
      e.target.textContent = 'Có thể mất mạng. Bấm lần nữa';
    }, true);
    const nut = tran ? xacNhan('⚔ Khiêu chiến', tran, false) : goi ? xacNhan('⚡ Gặp ngay', goi, true) : null;
    const than = tao('div');
    const tabs = [['tin', 'ⓘ Thông tin'], ...(khoa === 'duong_ty' ? [['tt', '💬 Tương tác']] : [])];
    const thanh = tao('div', { className: 'ctv-boss-tab' });
    const veThan = () => {
      const m = moTab[khoa];
      than.replaceChildren(...(m === 'tin' ? [thongTin(khoa)] : m === 'tt' ? [tuongTac()] : []));
      thanh.querySelectorAll('button').forEach((x) => x.setAttribute('aria-expanded', String(x.dataset.m === m)));
    };
    for (const [m, chu] of tabs) {
      const b2 = tao('button', { type: 'button', textContent: chu, onclick: () => { moTab[khoa] = moTab[khoa] === m ? '' : m; veThan(); } });
      b2.dataset.m = m;
      thanh.append(b2);
    }
    veThan();
    return tao('article', { className: 'ctv-trum' },
      tao('header', {},
        anh ? tao('img', { src: anh, alt: '' }) : tao('span', { className: 'ctv-mat', textContent: '🎭' }),
        tao('div', {}, tao('h4', { textContent: ten }), tao('span', { className: 'ctv-cap', textContent: mo }), tao('small', { textContent: trang }))),
      ...(nut ? [nut] : []), thanh, than);
  };

  let cuNguoi = '';
  let cuTin = '';
  const ve = () => {
    const run = tt.state().run;
    k.hidden = !run;
    if (!run) return;
    const nguoi = Object.entries(run.npc).filter(([, n]) => n.song && !n.chuaGap && tuoiCua(run, n) >= 18).sort((a, b) => b[1].canhGioi - a[1].canhGioi);
    const R = tt.core['kernel/realms'];
    const moi = nguoi.map(([id, n]) => `${id}${n.canhGioi}`).join() + dsDongHanh(run);
    if (moi !== cuNguoi) {
      cuNguoi = moi;
      chon.forEach((sel, i) => {
        sel.replaceChildren(new Option('Không rủ', ''), ...nguoi.map(([id, n]) => new Option(`${n.ten} · ${R.tenCanhGioi(n.canhGioi, n.tieuCanhGioi)}`, id)));
        sel.value = dsDongHanh(run)[i] ?? '';
      });
    }
    const data = run.modData?.[ID] ?? {};
    const dg = data.dg ?? {};
    const ty = data.ty ?? {};
    const oDo = (buoc) => (dg.buoc !== buoc ? '' : run.viTri === dg.slot ? 'Đang ở ngay trước mặt bạn' : `Đang ở ${dg.ten}, hãy đi tới đó`);
    const trangDG = oDo('boss') || (['cho_ve', 'boss2', 'xong'].includes(dg.buoc) ? 'Đã đánh bại' : 'Chưa xuất hiện');
    const trangDT = oDo('boss2') || (dg.buoc === 'xong' ? 'Đã đánh bại' : dg.buoc === 'cho_ve' ? `Xuất hiện vào năm ${Math.ceil(dg.nam)}` : 'Chưa xuất hiện');
    const coTy = ty.buoc === 'gap';
    const the_ = [
      {
        ten: 'Kẻ Che Mặt Nạ', mo: 'Hóa Thần viên mãn · 150 năm một lần',
        trang: `Ước lượng thắng: ${uocLuong(tt, run)}% · Đã thắng: ${data.thangMatNa ?? 0}`, tran: 'mat_na',
      },
      {
        goi: 'duong_gian', ten: 'Quỷ Nhãn Dương Gian', anh: ANH_TRUM[TRAN_DICH.duong_gian], mo: 'Hóa Thần viên mãn · gấp 5 lần Kẻ Che Mặt Nạ',
        trang: trangDG, tran: dg.buoc === 'boss' && run.viTri === dg.slot ? 'duong_gian' : '',
      },
      {
        goi: 'duong_gian_2', ten: 'Dương Tiễn', anh: ANH_TRUM[TRAN_DICH.duong_gian_2], mo: 'Độ Kiếp viên mãn',
        trang: trangDT, tran: dg.buoc === 'boss2' && run.viTri === dg.slot ? 'duong_gian_2' : '',
      },
      {
        goi: 'duong_ty', ten: 'Quỷ Nhãn Dương Tỷ', anh: ANH_TRUM[TRAN_DICH.duong_ty], mo: 'Hóa Thần viên mãn · gấp 5 lần Dương Gian nếu bạn ra tay',
        trang: ty.buoc === 'thang' ? 'Đã đánh bại' : coTy ? 'Đến từ thế giới song song, không chủ động gây chiến' : 'Chưa được triệu hồi', tran: coTy ? 'duong_ty' : '',
      },
    ];
    const di = dsDongHanh(run).join();
    const dau = JSON.stringify([di, the_.map((x) => [x.trang, x.tran]), run.npc[ty.id]?.haoCam, run.npc[ty.id]?.song]);
    if (dau === cuTin) return;
    cuTin = dau;
    ds.replaceChildren(...the_.map(the));
  };
  return { khung: k, ve };
}

// Tỉ lệ đột phá đại cảnh giới hiện tại của một NPC (tỉ lệ gốc, chưa tính đan dược, hộ pháp)
function tiLeHienTai(tt, run, id) {
  const n = run.npc[id];
  if (!n) return '';
  const R = tt.core['kernel/realms'];
  if (!n.song) return `${n.ten}: đã mất`;
  const sau = R.CANH_GIOI[n.canhGioi + 1];
  if (!sau) return `${n.ten}: đã ở cảnh giới cao nhất`;
  const ghim = run.modData?.[ID]?.tiLeDP?.[id];
  const he = tt.core['balance/cultivation']?.NPC_BREAK_FACTOR?.[n.phamChat] ?? 1;
  const goc = Math.round(Math.min(1, (sau.tiLeDotPha ?? 0) * he) * 1000) / 10;
  const khoa = n.canhGioi >= 5 && !daMo(run, id) ? ' (chưa mở đường)' : '';
  return `${n.ten}: ${ghim ?? goc}%${ghim ? ' đã ghim' : ''}${khoa}`;
}

// Thẻ tỉ lệ đột phá cho người đang chọn / nhóm đang chọn
function veTiLe(tt, layIds) {
  const k = document.createElement('div');
  k.className = 'ctv-page';
  const o = Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '100', value: '100' });
  o.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;font:inherit;color:#222;background:#fff';
  const nut = (text, them) =>
    tt.ui.kit.button({
      text,
      kind: 'flat',
      onClick: () => {
        const ids = layIds().filter(Boolean);
        if (!ids.length) return tt.ui.toast('Chưa chọn ai.');
        ketQua = '';
        tt.game.modAction(ID, 'dp_npc', { ids, tiLe: o.value, ...them });
        if (ketQua) tt.ui.toast(ketQua);
      },
    });
  const nay = tao('div', { style: 'white-space:pre-line;font-weight:700' });
  let daGan = false;
  const hen = setInterval(() => {
    if (!k.isConnected) return daGan && clearInterval(hen);
    daGan = true;
    const run = tt.state().run;
    const dong = run ? layIds().filter(Boolean).slice(0, 20).map((id) => tiLeHienTai(tt, run, id)).filter(Boolean) : [];
    const chu = dong.length ? `Tỉ lệ hiện tại:\n${dong.join('\n')}` : 'Chọn người để xem tỉ lệ hiện tại.';
    if (nay.dataset.chu !== chu) nay.textContent = nay.dataset.chu = chu;
  }, 700);
  k.append(nay, 'Tỉ lệ đột phá đại cảnh giới (%)', o, nut('Đột phá theo %', {}), nut('Ghim % cho lần họ tự đột phá', { ghim: true }), nut('Bỏ ghim', { boGhim: true }));
  return k;
}

function tangNpc(tt, ctx, { id, kieu, so }) {
  const life = tt.core['character/npc_life'];
  const R = tt.core['kernel/realms'];
  if (!ctx.run.npc[id]) loi(tt, 'Không tìm thấy người này.');
  life.syncNpc(ctx, id); // tính bù đời người này tới hiện tại trước khi sửa
  const n = ctx.run.npc[id];
  // Không báo lỗi ở đây: báo lỗi sẽ hoàn tác cả lần tính bù
  if (!n || !n.song) return;

  const cuoi = () => (n.canhGioi === 0 ? 0 : R.TIEU_CANH_GIOI.length - 1);
  const can = () => R.tuViCan(n.canhGioi, n.tieuCanhGioi);
  const toiDinh = () => {
    n.tieuCanhGioi = cuoi();
    n.tuVi = can();
  };

  if (kieu === 'so') {
    n.tuVi += soNhap(tt, so);
    while (n.tieuCanhGioi < cuoi() && n.tuVi >= can()) {
      n.tuVi -= can();
      n.tieuCanhGioi++;
    }
    if (n.tieuCanhGioi >= cuoi()) n.tuVi = Math.min(n.tuVi, can());
  } else if (kieu === 'tang') {
    if (n.tieuCanhGioi < cuoi()) {
      n.tieuCanhGioi++;
      n.tuVi = 0;
    } else n.tuVi = can();
  } else if (kieu === 'dinh') toiDinh();
  else if (kieu === 'dot_pha') {
    if (n.canhGioi >= R.CANH_GIOI_MAX) loi(tt, 'Người này đã ở cảnh giới cao nhất.');
    quaThienMon(tt, ctx, n.canhGioi, id);
    toiDinh();
    const rng = life.npcRng(ctx, id, life.beatOf(ctx.run.nam));
    life.attemptBreak(ctx, id, n, ctx.run.nam, rng, false, { bonus: 1, deathFactor: 0 });
  }
}

function nguoiConSong(tt, ctx, id) {
  const n = ctx.run.npc[id];
  if (!n || !n.song) loi(tt, 'Không tìm thấy người này.');
  return n;
}

// Kết giao ngay: bỏ điều kiện hảo cảm, số năm quen và chênh cảnh giới
function ketGiao(tt, ctx, { id }) {
  const n = nguoiConSong(tt, ctx, id);
  if (n.danhPhan === 'bang_huu') loi(tt, 'Hai người đã là bằng hữu.');
  if (['dao_lu', 'de_tu', 'su_phu'].includes(n.danhPhan)) loi(tt, 'Hai người đã có quan hệ thân hơn bằng hữu.');
  delete n.chuaGap;
  n.haoCam = Math.max(n.haoCam, 60);
  if (!tt.core['character/npc'].datDanhPhan(ctx, id, 'bang_huu')) loi(tt, 'Game không cho đổi quan hệ với người này (người thân, luật sư môn…).');
  ketQua = `Đã kết giao với ${n.ten}.`;
}

function thuDeTu(tt, ctx, { id }) {
  const n = nguoiConSong(tt, ctx, id);
  delete n.chuaGap;
  n.haoCam = Math.max(n.haoCam, 60);
  let lyDo;
  epThu = true;
  try {
    lyDo = tt.core['character/disciple'].takeDisciple(ctx, id);
  } finally {
    epThu = false;
  }
  if (lyDo) loi(tt, lyDo);
  ketQua = `${n.ten} đã bái bạn làm sư phụ.`;
}

// Nút bấm cho hai việc trên
function lamQuanHe(tt, hanhDong, id) {
  if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
  if (!id) return bao(tt, 'Hãy chọn một người trước.');
  ketQua = '';
  tt.game.modAction(ID, hanhDong, { id });
  if (ketQua) bao(tt, ketQua);
}

// Dùng đúng giới hạn của game: đủ 18 tuổi cả hai bên, không phải người thân
function nguoiTinhDuyen(tt, ctx, id) {
  const n = ctx.run.npc[id];
  const kin = tt.core['character/family_kin'];
  if (!n || !n.song) loi(tt, 'Không tìm thấy người này.');
  if (!kin.romanceAgeOk(ctx.run, n)) loi(tt, 'Cả hai phải đủ 18 tuổi.');
  // Anh chị em được phép (người chơi yêu cầu); cha mẹ, con cháu và thân thích khác vẫn khoá
  if (!laAnhChiEm(ctx.run, id) && kin.isKinOfPlayer(ctx.run, id)) loi(tt, 'Đây là người thân của bạn.');
  return n;
}

function laAnhChiEm(run, id) {
  return !!run.birth?.siblings?.includes(id);
}

function doiGioiTinh(tt, ctx, { id, gioiTinh }, h) {
  const n = ctx.run.npc[id];
  if (!n) loi(tt, 'Không tìm thấy người này.');
  if (gioiTinh !== 'nam' && gioiTinh !== 'nu') loi(tt, 'Giới tính không hợp lệ.');
  // Đổi luôn khóa chân dung: ảnh riêng gắn theo ID (của game hay mod đồ giám) không đè lên giới tính mới
  const data = { ...(h.data() ?? {}) };
  const goc = { ...(data.faceGoc ?? {}) };
  goc[id] ??= { k: n.faceKey ?? null, g: n.gioiTinh };
  if (goc[id].g !== gioiTinh) n.faceKey = `doi.${gioiTinh}.${id}`;
  else if (goc[id].k) n.faceKey = goc[id].k;
  else delete n.faceKey;
  data.faceGoc = goc;
  h.setData(data);
  n.gioiTinh = gioiTinh;
  ketQua = `${n.ten} nay là ${gioiTinh === 'nam' ? 'nam' : 'nữ'}.`;
}

function toLong(tt, ctx, { id, tiLe, daoLu, boQua }) {
  const p = tiLeNhap(tt, tiLe);
  const n = nguoiTinhDuyen(tt, ctx, id);
  const npc = tt.core['character/npc'];
  const ruot = laAnhChiEm(ctx.run, id);
  // Game chặn anh chị em, nên trường hợp này mod ghi danh phận trực tiếp
  const chan = n.danhPhan === 'dao_lu' ? 'Hai người đã là đạo lữ.' : ruot ? undefined : npc.bondBlock(ctx, id, 'dao_lu');
  // Bỏ qua thù ghét: vẫn giữ giới hạn đủ 18 tuổi và người thân (đã kiểm ở trên)
  const ep = !!chan && boQua && n.danhPhan !== 'dao_lu';
  if (chan && !ep) loi(tt, chan);
  if (ctx.rng.next() >= p) {
    ketQua = `${n.ten} chưa nhận lời. Có thể tỏ lại ngay.`;
    return;
  }
  n.tinhY = true;
  delete n.oneSidedLove;
  n.haoCam = Math.max(n.haoCam, 80);
  const thang = ruot || ep;
  if (boQua) n.haoCam = 100;
  if (daoLu && thang) n.danhPhan = 'dao_lu';
  if (daoLu && (thang || npc.datDanhPhan(ctx, id, 'dao_lu'))) ketQua = `${n.ten} đã nhận lời, hai người kết thành đạo lữ.`;
  else ketQua = `${n.ten} đã có tình ý với bạn.`;
}

function cauTu(tt, ctx, { id, tiLe, sinhNgay }) {
  const p = tiLeNhap(tt, tiLe);
  const n = nguoiTinhDuyen(tt, ctx, id);
  if (n.danhPhan !== 'dao_lu' && n.danhPhan !== 'thiep') loi(tt, 'Chỉ cầu tự được với đạo lữ.');
  if (ctx.rng.next() >= p) {
    ketQua = 'Chưa có duyên. Có thể cầu tự lại ngay.';
    return;
  }
  const gd = (ctx.run.family ??= { members: [], pending: [] });
  gd.pending.push({ partner: id, due: sinhNgay ? ctx.run.nam : ctx.run.nam + 1 });
  delete n.conceiveFails;
  if (sinhNgay) {
    const truoc = gd.members.length;
    tt.core['character/family'].birthsDue(ctx);
    ketQua = ctx.run.family.members.length > truoc ? 'Đứa trẻ đã chào đời.' : 'Đã có tin vui, đứa trẻ sẽ sinh khi thời gian trôi.';
  } else ketQua = `Có tin vui với ${n.ten}. Một năm nữa sinh.`;
}

function hoiSinh(tt, ctx, { id, xoaThu }) {
  const n = ctx.run.npc[id];
  if (!n) loi(tt, 'Không còn dữ liệu của người này.');
  if (n.song) loi(tt, 'Người này vẫn còn sống.');
  const nam = ctx.run.nam;
  // Tuổi lúc mất: thời gian đã khuất không tính vào tuổi
  let tuoi = Math.max(0, Math.floor((n.namMat ?? nam) - n.namSinh));
  n.song = true;
  delete n.namMat;
  delete n.deathCause;
  delete n.killedBy;
  delete n.biGiet;
  delete n.lifespanLost;
  n.namCapNhat = nam; // không tính bù những năm đã khuất
  const { npcLifespan } = tt.core['character/npc_items'];
  const tho = npcLifespan(n);
  // Người già được trẻ lại (không xuống dưới 18). Người mất khi còn nhỏ giữ nguyên tuổi
  if (tuoi >= 18 && tuoi > tho * 0.7) tuoi = Math.min(tuoi, Math.max(18, Math.floor(tho * 0.5)));
  n.namSinh = Math.floor(nam) - tuoi;
  if (tho < tuoi + 20) n.extraLifespan = (n.extraLifespan ?? 0) + (tuoi + 20 - tho);
  if (xoaThu) {
    n.haoCam = Math.max(n.haoCam, 50);
    if (n.danhPhan === 'ke_thu') delete n.danhPhan;
  }
  ketQua = `${n.ten} đã sống lại, ${tuoi} tuổi.`;
}

// Thẻ Hồi sinh: mỗi người một thẻ riêng, xem được chi tiết trước khi gọi về
function veHoiSinh(tt) {
  const tao = (the, thuoc) => Object.assign(document.createElement(the), thuoc);
  const khung = tao('div', { className: 'ctv-page' });
  const dau = tao('div', { className: 'ctv-hon' });
  const tim = tao('input', { type: 'search', placeholder: 'Tìm người đã khuất theo tên, quan hệ…' });
  tim.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 10px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const tick = tao('input', { type: 'checkbox', checked: true });
  const nhan = tao('label', {});
  nhan.append(tick, ' Xoá oán thù khi hồi sinh');
  const ds = tao('div', { className: 'ctv-page' });
  const het = tao('button', { type: 'button', className: 'ctv-chinh' });
  let xem = null;
  let choHet = false;
  const goi = (ids) => {
    for (const id of ids) tt.game.modAction(ID, 'hoi_sinh', { id, xoaThu: tick.checked });
    bao(tt, ids.length > 1 ? `Đã hồi sinh ${ids.length} người.` : 'Đã hồi sinh.');
    ve();
  };
  let hien = [];
  const ve = () => {
    const run = tt.state().run;
    const bang = bangQuanHe(tt);
    const tat = Object.entries(run?.npc ?? {}).filter(([, n]) => !n.song && !n.chuaGap);
    const chu = boDau(tim.value.trim());
    hien = tat
      .filter(([id, n]) => boDau(`${n.ten} ${quanHe(tt, bang, id, n)}`).includes(chu))
      .sort((x, y) => (y[1].namMat ?? 0) - (x[1].namMat ?? 0));
    dau.replaceChildren(
      tao('b', { textContent: '🕯 Cõi U Minh' }),
      tao('span', { textContent: tat.length ? `${tat.length} hồn đang chờ được gọi về` : 'Chưa có ai khuất núi. Mọi người vẫn bình an.' }),
    );
    tim.hidden = nhan.hidden = het.hidden = !tat.length;
    choHet = false;
    het.textContent = `Hồi sinh cả ${hien.length} người`;
    het.disabled = !hien.length;
    ds.replaceChildren(...hien.map(([id, n]) => {
      const the = tao('div', { className: 'ctv-mo' });
      const qh = quanHe(tt, bang, id, n);
      const tuoi = n.namMat != null ? Math.max(0, Math.floor(n.namMat - n.namSinh)) : null;
      const chuThe = tao('div', {});
      chuThe.append(
        tao('strong', { textContent: n.ten }),
        tao('small', { textContent: `${qh}${n.namMat != null ? ` · mất năm ${Math.floor(n.namMat)}` : ''}` }),
      );
      const them = tao('button', { type: 'button', className: 'ctv-phu', textContent: xem === id ? 'Thu gọn ▲' : 'Xem thêm ▼' });
      them.onclick = () => {
        xem = xem === id ? null : id;
        ve();
      };
      const goiVe = tao('button', { type: 'button', className: 'ctv-chinh', textContent: 'Hồi sinh' });
      goiVe.onclick = () => goi([id]);
      the.append(chuThe, them, goiVe);
      if (xem === id) {
        const dl = tao('ul', {});
        dl.append(...[
          `Cảnh giới lúc mất: ${tt.core['kernel/realms'].tenCanhGioi(n.canhGioi, n.tieuCanhGioi)}`,
          tuoi != null && `Hưởng dương ${tuoi} tuổi`,
          n.deathCause === 'het_tho' && 'Ra đi vì hết thọ nguyên',
          `Hảo cảm với bạn: ${n.haoCam}`,
          'Khi trở về: người già được trẻ lại, người mất khi còn nhỏ giữ nguyên tuổi.',
        ].filter(Boolean).map((t) => tao('li', { textContent: t })));
        the.append(dl);
      }
      return the;
    }));
    if (tat.length && !hien.length) ds.textContent = 'Không tìm thấy ai.';
  };
  het.onclick = () => {
    if (!choHet) {
      choHet = true;
      het.textContent = `Bấm lần nữa để hồi sinh ${hien.length} người`;
      return;
    }
    goi(hien.map(([id]) => id));
  };
  tim.oninput = ve;
  khung.append(dau, tim, nhan, ds, het);
  ve();
  return { khung, ve };
}

function tamMa(tt, ctx, { kieu, so }, h) {
  if (kieu === 'khoa') {
    const data = { ...(h.data() ?? {}) };
    data.khoaTamMa = !data.khoaTamMa;
    h.setData(data);
    return;
  }
  const nv = ctx.run.nhanVat;
  const x = kieu === 'xoa' ? 0 : Math.floor(Number(so));
  if (!Number.isFinite(x) || x < 0 || x > 10000) loi(tt, 'Hãy nhập số từ 0 đến 10.000.');
  const cu = nv.chiSo.tam_ma;
  nv.chiSo.tam_ma = kieu === 'tang' ? cu + x : kieu === 'giam' ? Math.max(0, cu - x) : x;
  // Nghiệp (phần tâm ma không gỡ được) không bao giờ lớn hơn tâm ma
  if (nv.karmaDemon > nv.chiSo.tam_ma) nv.karmaDemon = nv.chiSo.tam_ma;
}

function veTamMa(tt) {
  const kit = tt.ui.kit;
  const khung = document.createElement('div');
  const tin = document.createElement('div');
  const o = document.createElement('input');
  o.type = 'number';
  o.min = '0';
  o.value = '10';
  o.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const hang = document.createElement('div');
  hang.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  const ve = () => {
    const run = tt.state().run;
    tin.textContent = run
      ? `Tâm ma của bạn: ${run.nhanVat.chiSo.tam_ma} · Khoá không cho tăng: ${run.modData?.[ID]?.khoaTamMa ? 'đang bật' : 'đang tắt'}`
      : 'Chưa vào kiếp nào.';
  };
  const nut = (text, kieu) =>
    kit.button({
      text,
      kind: 'flat',
      onClick: () => {
        if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
        tt.game.modAction(ID, 'tam_ma', { kieu, so: o.value });
        ve();
      },
    });
  hang.append(nut('Đặt bằng số này', 'dat'), nut('Tăng thêm', 'tang'), nut('Giảm bớt', 'giam'), nut('Xoá sạch', 'xoa'), nut('Bật / tắt khoá', 'khoa'));
  khung.append(kit.section({ title: 'Tâm ma (bản thân)' }), tin, o, hang);
  ve();
  return { khung, ve };
}

// Năm khóa Thiên Môn của game (bản cập nhật mới)
const KHOA = [['luong', 'Lương'], ['minh', 'Bắc Minh'], ['ung', 'Đại Ung'], ['thinh', 'Thịnh'], ['viem', 'Viêm']];
const TT_KHOA = { intact: 'còn nguyên', broken: 'đã vỡ', held: 'trong tay bạn' };

function khoaTroi(tt, ctx, { khoa, tinhTrang }) {
  const g = tt.core['world/heaven_gate'];
  if (!g?.setGateLock) loi(tt, 'Bản game này chưa có Năm khóa Thiên Môn. Hãy tải lại trang để cập nhật.');
  if (ctx.run.gate?.ending) loi(tt, 'Kiếp này đã chốt kết, không đổi khóa được nữa.');
  for (const [id] of KHOA) if (khoa === 'all' || khoa === id) g.setGateLock(ctx, id, tinhTrang, 'player', true);
}

function ketTroi(tt, ctx, { id }) {
  if (ctx.run.gate?.ending) loi(tt, 'Kiếp này đã chốt một kết rồi.');
  if (!tt.core['world/heaven_gate'].setGateEnding(ctx, id)) loi(tt, 'Game không nhận kết này.');
}

function veThienMon(tt) {
  const kit = tt.ui.kit;
  const khung = document.createElement('div');
  const tin = document.createElement('div');
  tin.style.whiteSpace = 'pre-line';
  const o = () => {
    const x = document.createElement('select');
    x.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
    return x;
  };
  const khoa = o();
  khoa.append(new Option('Cả năm khóa', 'all'), ...KHOA.map(([id, ten]) => new Option(`Khóa ${ten}`, id)));
  const ket = o();
  const ds = [...(tt.content.endings?.values() ?? [])];
  ket.append(...ds.map((e) => new Option(`${e.ten}${e.passable ? ' (bước qua cửa được)' : ''}`, e.id)));
  const ve = () => {
    const gate = tt.state().run?.gate;
    const dong = KHOA.map(([id, ten]) => `Khóa ${ten}: ${TT_KHOA[gate?.locks?.[id]?.state] ?? 'chưa định'}`);
    if (gate?.ending) dong.push(`Kết đã chốt: ${tt.content.endings.get(gate.ending.id)?.ten ?? gate.ending.id}`);
    tin.textContent = dong.join('\n');
  };
  const goiGame = (hanhDong, args) => {
    if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
    tt.game.modAction(ID, hanhDong, args);
    ve();
  };
  const hang = document.createElement('div');
  hang.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  for (const [text, tinhTrang] of [['Còn nguyên', 'intact'], ['Phá vỡ', 'broken'], ['Giữ trong tay', 'held']])
    hang.append(kit.button({ text, kind: 'flat', onClick: () => goiGame('khoa_troi', { khoa: khoa.value, tinhTrang }) }));
  // Kết không đổi lại được, nên phải bấm hai lần
  let cho = '';
  const chot = kit.button({
    text: 'Chốt kết này (bấm 2 lần)',
    kind: 'flat',
    onClick: () => {
      if (cho !== ket.value) {
        cho = ket.value;
        return bao(tt, 'Kết đã chốt thì không đổi được. Bấm lần nữa để xác nhận.');
      }
      cho = '';
      goiGame('ket_troi', { id: ket.value });
    },
  });
  khung.append(kit.section({ title: 'Năm khóa Thiên Môn (của game)' }), tin, khoa, hang, ket, chot);
  ve();
  return { khung, ve };
}

function moCong(tt, id, mo) {
  if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
  tt.game.modAction(ID, 'thien_mon', { id, mo });
  bao(tt, mo ? 'Đã mở đường: Luyện Hư → Hợp Thể → Đại Thừa → Độ Kiếp.' : 'Đã đóng đường trên Hóa Thần.');
}

function trangThai(tt, x) {
  const R = tt.core['kernel/realms'];
  return `${R.tenCanhGioi(x.canhGioi, x.tieuCanhGioi)} · tu vi ${Math.floor(x.tuVi)}/${R.tuViCan(x.canhGioi, x.tieuCanhGioi)}`;
}

function goi(tt, hanhDong, args) {
  const lay = () => {
    const run = tt.state().run;
    const x = run && (args.id ? run.npc[args.id] : run.nhanVat);
    return x ? { chu: trangThai(tt, x), song: x.song !== false } : null;
  };
  const truoc = lay();
  if (!truoc) return bao(tt, 'Chưa vào kiếp nào.');
  tt.game.modAction(ID, hanhDong, args);
  const sau = lay();
  if (!sau) return;
  if (!sau.song) bao(tt, 'Người này đã qua đời.');
  else bao(tt, truoc.chu === sau.chu ? `Không đổi: ${sau.chu}` : `${truoc.chu} → ${sau.chu}`);
}

function khiHuyet(tt) {
  const nv = tt.state().run?.nhanVat;
  return nv ? Math.round(tt.core['combat/setup'].khiHuyetToiDaTa(nv, tt.game.readCtx().content)) : 0;
}

// Phần chỉ dành cho bản thân: tự đột phá, trùng kết, khí huyết
function veBanThan(tt) {
  const kit = tt.ui.kit;
  const khung = document.createElement('div');
  const css = 'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const nhan = (text, o) => {
    const l = document.createElement('label');
    l.style.cssText = 'display:block;margin-top:4px';
    o.style.cssText = css;
    l.append(text, o);
    return l;
  };
  const oSo = (value, max) => {
    const o = document.createElement('input');
    o.type = 'number';
    o.min = '1';
    if (max) o.max = String(max);
    o.value = String(value);
    return o;
  };
  const oChon = (ds) => {
    const o = document.createElement('select');
    o.append(...ds.map(([v, t]) => new Option(t, v)));
    return o;
  };
  const tieuDe = (text) => kit.section({ title: text });
  const nut = (text, onClick) => kit.button({ text, kind: 'flat', onClick });
  const lam = (hanhDong, args) => {
    if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
    ketQua = '';
    tt.game.modAction(ID, hanhDong, args);
    if (ketQua) bao(tt, ketQua);
  };
  const dsPham = PHAM.map((k) => [k, TEN_PHAM[k]]);

  const tlDp = oSo(100, 100);
  const phamDp = oChon([['', 'Ngẫu nhiên theo game'], ...dsPham]);
  const thua = oChon([['', 'Không mất gì'], ['game', 'Chịu hậu quả theo game (có thể chết)']]);
  const tlTk = oSo(100, 100);
  const phamTk = oChon([['len', 'Lên 1 bậc'], ['giu', 'Giữ nguyên'], ...dsPham]);
  const hp = oSo(1000);
  const tinHp = document.createElement('div');
  const veHp = () => (tinHp.textContent = `Khí huyết tối đa hiện tại: ${khiHuyet(tt).toLocaleString('vi-VN')}`);
  const lamHp = (kieu) => {
    lam('khi_huyet', { kieu, so: hp.value });
    veHp();
  };

  khung.append(
    tieuDe('Tự đột phá'),
    nhan('Tỉ lệ thành công (1–100%)', tlDp),
    nhan('Phẩm chất nếu thành (từ Trúc Cơ)', phamDp),
    nhan('Nếu thất bại', thua),
    nut('Đột phá ngay', () => lam('dot_pha', { tiLe: tlDp.value, pham: phamDp.value, thua: thua.value })),
    tieuDe('Trùng kết'),
    nhan('Tỉ lệ thành công (1–100%)', tlTk),
    nhan('Phẩm chất nếu thành', phamTk),
    nut('Trùng kết', () => lam('trung_ket', { tiLe: tlTk.value, pham: phamTk.value })),
    tieuDe('Khí huyết'),
    tinHp,
    nhan('Số khí huyết', hp),
    nut('Cộng thêm', () => lamHp('cong')),
    nut('Đặt bằng số này', () => lamHp('dat')),
    nut('Trả về gốc', () => lamHp('bo')),
  );
  const oCs = {};
  const cs = chiSo(tt);
  for (const [k] of Ô) {
    oCs[k] = oSo(cs[k]);
    oCs[k].min = '0';
  }
  const khongHoi = document.createElement('input');
  khongHoi.type = 'checkbox';
  khongHoi.checked = cs.khongHoi;
  const nhanHoi = document.createElement('label');
  nhanHoi.style.cssText = 'display:block;margin:6px 0';
  nhanHoi.append(khongHoi, ' Chiêu không cần đợi lượt hồi');
  const doiCs = (goc) => {
    const moi = goc ? null : Object.fromEntries(Ô.map(([k]) => [k, oCs[k].value]));
    if (moi) moi.khongHoi = khongHoi.checked;
    lam('chi_so', { cs: moi });
    const sau = chiSo(tt);
    for (const [k] of Ô) oCs[k].value = String(sau[k]);
    khongHoi.checked = sau.khongHoi;
    veHp();
    bao(tt, goc ? 'Đã trả chỉ số về gốc.' : 'Đã áp dụng chỉ số.');
  };
  khung.append(
    tieuDe('Chiến đấu và tu luyện (100 = giữ nguyên)'),
    ...Ô.map(([k, ten]) => nhan(ten, oCs[k])),
    nhanHoi,
    nut('Áp dụng', () => doiCs(false)),
    nut('Trả về gốc', () => doiCs(true)),
  );

  veHp();
  return { khung, veHp };
}

const NHOM = [
  ['con', 'Con', (n) => n.generation === 1 || n.danhPhan === 'con'],
  ['chau', 'Cháu, chắt', (n) => n.generation > 1 || n.danhPhan === 'chau'],
  ['dao_lu', 'Đạo lữ, thiếp', (n) => n.danhPhan === 'dao_lu' || n.danhPhan === 'thiep'],
  ['de_tu', 'Đệ tử', (n) => n.danhPhan === 'de_tu'],
  ['all', 'Tất cả', () => true],
];

function lamNhieu(tt, ctx, { ids, viec, so }, h) {
  // Mở / đóng đường trên Hóa Thần cho cả nhóm, ghi một lần
  if (viec === 'mo' || viec === 'dong') {
    const data = { ...(h.data() ?? {}) };
    const ds = new Set(data.thienMon ?? []);
    const nguoi = ids.filter((id) => ctx.run.npc[id]?.song);
    for (const id of nguoi) {
      if (viec === 'mo') ds.add(id);
      else ds.delete(id);
    }
    data.thienMon = [...ds];
    h.setData(data);
    ketQua = `Đã ${viec === 'mo' ? 'mở' : 'đóng'} đường trên Hóa Thần cho ${nguoi.length} người.`;
    return;
  }
  const R = tt.core['kernel/realms'];
  // Kiểm số trước: báo lỗi giữa chừng sẽ hoàn tác cả lượt
  const x = Math.floor(Number(so));
  if (viec === 'so') soNhap(tt, so);
  if ((viec === 'hc_cong' || viec === 'hc_dat') && (so === '' || !Number.isFinite(x))) loi(tt, 'Hãy nhập số hảo cảm.');
  let xong = 0;
  let boQua = 0;
  for (const id of ids) {
    const n = ctx.run.npc[id];
    if (!n || !n.song) boQua++;
    else if (viec === 'hc_cong' || viec === 'hc_dat') {
      chinhHaoCam(tt, ctx, { id, kieu: viec === 'hc_cong' ? 'cong' : 'dat', so });
      xong++;
    } else if (viec === 'dot_pha' && (n.canhGioi >= R.CANH_GIOI_MAX || (n.canhGioi === 5 && !daMo(ctx.run, id)))) boQua++;
    else {
      tangNpc(tt, ctx, { id, kieu: viec, so });
      if (ctx.run.npc[id]?.song) xong++;
      else boQua++;
    }
  }
  ketQua = `Đã làm cho ${xong} người.` + (boQua ? ` Bỏ qua ${boQua} người (đã mất, đã tột đỉnh hoặc chưa mở đường trên Hóa Thần).` : '');
}

function veNhieu(tt) {
  const kit = tt.ui.kit;
  const R = tt.core['kernel/realms'];
  const khung = document.createElement('div');
  const kieuO = 'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const nhom = document.createElement('select');
  nhom.style.cssText = kieuO;
  nhom.append(...NHOM.map(([id, ten]) => new Option(ten, id)));
  const tim = document.createElement('input');
  tim.placeholder = 'Tìm tên hoặc quan hệ';
  tim.style.cssText = kieuO;
  const ds = document.createElement('div');
  ds.style.cssText = 'max-height:220px;overflow:auto;border:1px solid #8886;border-radius:6px;padding:6px;margin:4px 0';
  const oSo = (v) => {
    const o = document.createElement('input');
    o.type = 'number';
    o.value = v;
    o.style.cssText = kieuO;
    return o;
  };
  const soTv = oSo('1000');
  const soHc = oSo('20');
  const chon = new Set();
  let hien = [];
  let dau = '';
  const dem = document.createElement('div');
  const ve = () => {
    const loc = NHOM.find(([id]) => id === nhom.value)?.[2] ?? NHOM[0][2];
    const chu = tim.value.trim().toLowerCase();
    const bang = bangQuanHe(tt);
    hien = Object.entries(tt.state().run?.npc ?? {})
      .filter(([id, n]) => n.song && !n.chuaGap && loc(n) && boDau(`${n.ten} ${quanHe(tt, bang, id, n)}`).includes(boDau(chu)))
      .sort((a, b) => a[1].ten.localeCompare(b[1].ten, 'vi'));
    const dong = hien.map(([id, n]) => [id, `${n.ten} · ${quanHe(tt, bang, id, n)} · ${R.tenCanhGioi(n.canhGioi, n.tieuCanhGioi)} · hảo cảm ${n.haoCam}${daMo(tt.state().run, id) ? ' · đã mở đường' : ''}`]);
    dem.textContent = `Đã chọn ${chon.size} người`;
    const moi = JSON.stringify([dong, [...chon]]);
    if (moi === dau) return;
    dau = moi;
    ds.replaceChildren(
      ...dong.map(([id, text]) => {
        const l = document.createElement('label');
        l.style.cssText = 'display:block;padding:3px 0';
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = chon.has(id);
        c.onchange = () => {
          if (c.checked) chon.add(id);
          else chon.delete(id);
          ve();
        };
        l.append(c, ' ' + text);
        return l;
      }),
    );
    if (!dong.length) ds.textContent = 'Không có ai trong nhóm này.';
  };
  // Đổi nhóm thì bỏ chọn cũ, để không lỡ tay làm cả người đang ẩn
  nhom.onchange = () => {
    chon.clear();
    ve();
  };
  tim.oninput = ve;
  const hang = (...nut) => {
    const h = document.createElement('div');
    h.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:4px 0';
    h.append(...nut);
    return h;
  };
  const nut = (text, onClick) => kit.button({ text, kind: 'flat', onClick });
  const lam = (text, viec, o) =>
    nut(text, () => {
      // Chỉ làm với người đang hiện trong danh sách
      const ids = hien.map(([id]) => id).filter((id) => chon.has(id));
      if (!ids.length) return bao(tt, 'Chưa chọn ai.');
      ketQua = '';
      tt.game.modAction(ID, 'nhieu', { ids, viec, so: o?.value });
      if (ketQua) bao(tt, ketQua);
      ve();
    });
  khung.append(
    kit.section({ title: 'Làm cho nhiều người cùng lúc' }),
    nhom,
    tim,
    hang(
      nut('Chọn hết', () => {
        for (const [id] of hien) chon.add(id);
        ve();
      }),
      nut('Bỏ chọn', () => {
        chon.clear();
        ve();
      }),
    ),
    ds,
    dem,
    soTv,
    hang(lam('Cộng tu vi', 'so', soTv), lam('Lên 1 tầng', 'tang'), lam('Lên đỉnh', 'dinh'), lam('Đột phá đại cảnh giới', 'dot_pha')),
    hang(lam('Mở đường trên Hóa Thần', 'mo'), lam('Đóng đường trên Hóa Thần', 'dong')),
    soHc,
    hang(lam('Cộng hảo cảm', 'hc_cong', soHc), lam('Đặt hảo cảm bằng', 'hc_dat', soHc)),
  );
  ve();
  return { khung, ve, ids: () => hien.map(([id]) => id).filter((id) => chon.has(id)) };
}

// Quan hệ với người chơi: ưu tiên tên trong gia phả của game (con dâu, em rể…), rồi danh phận, rồi đời con cháu
function bangQuanHe(tt) {
  const ra = new Map();
  try {
    const cay = tt.core['admin/family_tree'].familyTree(tt.game.readCtx());
    const daXem = new Set();
    const duyet = (x) => {
      if (!x || typeof x !== 'object' || daXem.has(x)) return;
      daXem.add(x);
      if (x.id && typeof x.role === 'string') ra.set(x.id, x.role);
      for (const v of x instanceof Map ? x.values() : Object.values(x)) duyet(v);
    };
    duyet(cay);
  } catch {}
  return ra;
}

function quanHe(tt, bang, id, n) {
  if (bang.get(id)) return bang.get(id);
  let ten = '';
  try {
    if (n.danhPhan) ten = tt.core['character/npc'].bondName(n) ?? '';
  } catch {}
  if (ten) return ten;
  if (tt.state().run?.birth?.siblings?.includes(id)) return 'Anh chị em';
  return ['', 'Con', 'Cháu', 'Chắt'][Math.min(n.generation ?? 0, 3)] || 'Chưa có quan hệ';
}

const boDau = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

// Ô chọn người có tìm kiếm; <select> cũ được ẩn đi và vẫn giữ giá trị đang chọn
function boChon(tt, select) {
  select.style.display = 'none';
  const khung = document.createElement('div');
  const tim = document.createElement('input');
  tim.type = 'search';
  tim.placeholder = 'Tìm tên hoặc quan hệ: con, cháu, đạo lữ…';
  tim.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 10px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const loc = document.createElement('div');
  loc.className = 'ctv-loc';
  const ds = document.createElement('div');
  ds.className = 'ctv-ds';
  let nhom = '';
  let dau = '';
  let mo = true;
  const daChon = document.createElement('button');
  daChon.type = 'button';
  daChon.className = 'ctv-chon';
  const dem = document.createElement('small');
  daChon.onclick = () => {
    mo = true;
    tim.value = '';
    ve();
  };
  const ve = () => {
    const run = tt.state().run;
    const bang = bangQuanHe(tt);
    const dangChon = select.options[select.selectedIndex];
    daChon.textContent = dangChon && (dangChon.value || dangChon.value === '') ? `Đang chọn: ${dangChon.text} · Đổi người ▾` : 'Chọn người ▾';
    daChon.hidden = mo;
    tim.hidden = loc.hidden = ds.hidden = dem.hidden = !mo;
    const chu = boDau(tim.value.trim());
    const dong = [...select.options].map((o) => {
      const n = run?.npc?.[o.value];
      if (!n) return { id: o.value, ten: o.text, phu: '', qh: '' };
      const qh = quanHe(tt, bang, o.value, n);
      const phu = [qh, tt.core['kernel/realms'].tenCanhGioi(n.canhGioi, n.tieuCanhGioi)];
      if (!n.song && n.namMat) phu.push(`mất năm ${Math.floor(n.namMat)}`);
      return { id: o.value, ten: n.ten, phu: phu.join(' · '), qh: boDau(qh) };
    }).filter((d) => (!chu || boDau(`${d.ten} ${d.phu}`).includes(chu)) && (!nhom || !d.id || nhom.split('|').some((k) => d.qh.includes(k))));
    dem.textContent = `${dong.length} người`;
    const moi = JSON.stringify([dong, select.value]);
    if (moi === dau) return;
    dau = moi;
    ds.replaceChildren(...dong.map((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(select.value === d.id));
      const ten = document.createElement('strong');
      ten.textContent = d.ten;
      const phu = document.createElement('small');
      phu.textContent = d.phu;
      b.append(ten, phu);
      b.onclick = () => {
        select.value = d.id;
        mo = false;
        select.dispatchEvent(new Event('change'));
        ve();
      };
      return b;
    }));
    if (!dong.length) ds.textContent = 'Không tìm thấy ai. Thử tên khác hoặc bấm Tất cả.';
  };
  const nut = [['Tất cả', ''], ['Đạo lữ', 'dao lu|thiep'], ['Con', 'con'], ['Cháu, chắt', 'chau|chat'], ['Anh chị em', 'anh|chi|em']].map(([ten, k], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ten;
    b.setAttribute('aria-pressed', String(!i));
    b.onclick = () => {
      nhom = k;
      nut.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      ve();
    };
    return b;
  });
  loc.append(...nut);
  tim.oninput = ve;
  khung.append(daChon, tim, loc, dem, ds);
  return { khung, ve };
}

function themTho(tt, ctx, { id, so }) {
  const nam = soNhap(tt, so);
  const x = id ? ctx.run.npc[id] : ctx.run.nhanVat;
  if (!x || x.song === false) loi(tt, 'Người này không còn sống.');
  if (id) x.extraLifespan = (x.extraLifespan ?? 0) + nam;
  else x.thoNguyenThem = (x.thoNguyenThem ?? 0) + nam;
  delete x.lifespanLost; // gỡ luôn phần thọ đã bị tổn
  ketQua = `Đã thêm ${nam} năm thọ nguyên.`;
}

function datLinhCan(tt, ctx, { id, pham }) {
  const lc = tt.core['character/linh_can'];
  const x = id ? ctx.run.npc[id] : ctx.run.nhanVat;
  if (!x) loi(tt, 'Không tìm thấy người này.');
  const cu = id ? x.spiritRoot : x.linhCan;
  const moi = lc.rollElements(ctx.rng, lc.linhCanDef(ctx.content, pham), undefined, cu?.he);
  if (id) {
    x.spiritRoot = moi;
    x.rootProbed = true;
  } else x.linhCan = moi;
  ketQua = `Linh căn đã đổi: ${lc.linhCanDef(ctx.content, pham).ten}.`;
}

// Thẻ "Thọ nguyên & linh căn" cho bản thân (layId trả '') hoặc người đang chọn
function veThoCan(tt, layId) {
  const kit = tt.ui.kit;
  const khung = document.createElement('div');
  const o = document.createElement('input');
  o.type = 'number';
  o.value = '100';
  const chon = document.createElement('select');
  try {
    const lc = tt.core['character/linh_can'];
    chon.append(...lc.phamLinhCanKeys(tt.content).map((k) => new Option(lc.linhCanDef(tt.content, k).ten, k)));
  } catch {}
  for (const x of [o, chon]) x.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const nut = (text, ten, args) =>
    kit.button({
      text,
      kind: 'flat',
      onClick: () => {
        if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
        ketQua = '';
        tt.game.modAction(ID, ten, args());
        if (ketQua) bao(tt, ketQua);
      },
    });
  khung.append(
    'Số năm thọ thêm', o, nut('Tăng tuổi thọ', 'tho', () => ({ id: layId(), so: o.value })),
    'Phẩm linh căn', chon, nut('Đổi linh căn', 'linh_can', () => ({ id: layId(), pham: chon.value })),
  );
  khung.className = 'ctv-page';
  return khung;
}

// Nút nổi + cửa sổ kéo được, phóng to thu nhỏ; vị trí và cỡ được nhớ lại
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif';
const nho = {
  doc(k, md) {
    try {
      return JSON.parse(localStorage.getItem(`${ID}:${k}`)) ?? md;
    } catch {
      return md;
    }
  },
  ghi(k, v) {
    try {
      localStorage.setItem(`${ID}:${k}`, JSON.stringify(v));
    } catch {}
  },
};

// Kéo `khung` bằng `tay`, thả đâu đứng đó. Trả về hàm cho biết lần bấm vừa rồi có phải là kéo
function keoDuoc(tay, khung, khoa) {
  let g = null;
  let daKeo = false;
  const dat = (x, y) => {
    const r = khung.getBoundingClientRect();
    // Luôn chừa lại một phần trên màn hình để còn nắm kéo về
    x = Math.max(0, Math.min(x, window.innerWidth - Math.min(r.width || 38, 120)));
    y = Math.max(0, Math.min(y, window.innerHeight - 44));
    Object.assign(khung.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto', transform: 'none' });
    return { x, y };
  };
  let viTri = nho.doc(khoa, null);
  if (viTri) viTri = dat(viTri.x, viTri.y);
  tay.style.touchAction = 'none';
  tay.onpointerdown = (e) => {
    daKeo = false;
    if (e.target !== tay && e.target.closest?.('button')) return;
    const r = khung.getBoundingClientRect();
    g = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
    tay.setPointerCapture?.(e.pointerId);
  };
  tay.onpointermove = (e) => {
    if (!g || (!daKeo && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8)) return;
    daKeo = true;
    viTri = dat(e.clientX - g.dx, e.clientY - g.dy);
  };
  tay.onpointerup = tay.onpointercancel = () => {
    if (daKeo) nho.ghi(khoa, viTri);
    g = null;
  };
  return () => daKeo && !(daKeo = false);
}

// ——— Giải thích từng khu ———
const GIUP = {
  'Thiên Đạo ban thưởng': ['Cải mệnh một lần: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh.', 'Nhận linh thạch: nhập số rồi bấm.'],
  'Thọ nguyên và linh căn': ['Tăng tuổi thọ: cộng số năm và gỡ phần thọ đã bị tổn.', 'Đổi linh căn: chọn phẩm, game rút lại hệ và ưu tiên hệ cũ.'],
  'Tu vi và cảnh giới': ['Cộng số: thêm đúng lượng tu vi đã nhập.', 'Lên 1 tầng hoặc lên đỉnh: tăng trong cảnh giới hiện tại.', 'Từ Hóa Thần trở lên cần mở đường trước.'],
  'Hảo cảm': ['Cộng thêm hoặc đặt mức tình cảm của người đang chọn với bạn.'],
  'Tình duyên, cầu tự, giới tính': ['Tỏ lòng: chọn tỉ lệ, có thể kết đạo lữ luôn.', 'Cầu tự: chỉ với đạo lữ, có thể sinh ngay.', 'Yêu cầu cả hai đủ 18 tuổi.'],
  'Nhiều người': ['Chọn nhóm, tick người cần làm rồi bấm việc muốn thực hiện.', 'Đổi nhóm sẽ bỏ chọn cũ để tránh làm nhầm.'],
  'Thiên Môn': ['Đặt trạng thái từng khóa hoặc cả năm khóa.', 'Kết đã chốt thì không đổi lại được, nên xuất bản lưu trước.'],
};
function giup(ten) {
  const d = document.createElement('details');
  d.className = 'ctv-giup';
  const t = document.createElement('summary');
  t.textContent = 'ⓘ Xem tác dụng và cách dùng';
  const ul = document.createElement('ul');
  ul.append(...(GIUP[ten] ?? []).map((c) => Object.assign(document.createElement('li'), { textContent: c })));
  d.append(t, ul);
  return d;
}

// ——— Giờ Việt Nam (GMT+7) và ngày lễ ———
// Lễ âm lịch ghi sẵn ngày dương đến năm 2030
const TET = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-02'];
const TRUNG_THU = ['2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12'];
const LE = {
  '01-01': ['🎆', 'Chúc mừng năm mới!', 'Đạo hữu năm nay đột phá thuận lợi. Nhớ nghỉ mắt giữa các lần bế quan.', '#9a6a00'],
  '02-14': ['💞', 'Lễ Tình nhân', 'Đừng quên hỏi thăm đạo lữ, và người thương ngoài đời.', '#a8235a'],
  '03-08': ['🌷', 'Quốc tế Phụ nữ', 'Gửi một lời chúc đến những người phụ nữ quanh bạn nhé.', '#a8235a'],
  '04-30': ['🎉', 'Ngày Thống nhất 30/4', 'Nghỉ lễ vui vẻ, đi đường cẩn thận.', '#b3261e'],
  '09-02': ['🎉', 'Quốc khánh 2/9', 'Chúc đạo hữu ngày lễ vui.', '#b3261e'],
  '10-20': ['🌷', 'Phụ nữ Việt Nam', 'Một lời chúc nhỏ cũng đủ làm ai đó vui.', '#a8235a'],
  '10-31': ['🎃', 'Đêm Halloween', 'Âm khí đang thịnh, coi chừng tâm ma. Đừng thức quá khuya.', '#a8520a'],
  '12-24': ['🎄', 'Đêm Giáng sinh', 'Chúc đạo hữu một đêm ấm áp.', '#1f6b45'],
  '12-25': ['🎄', 'Giáng sinh vui vẻ!', 'Dành chút thời gian cho người thân nhé.', '#1f6b45'],
  '12-31': ['🎇', 'Đêm Giao thừa dương lịch', 'Sắp sang năm mới. Nhớ xuất bản lưu để giữ lại hành trình năm nay.', '#5b3a99'],
};
function gioVN() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { ngay: `${p.year}-${p.month}-${p.day}`, hien: `${p.day}/${p.month}/${p.year}`, gio: `${p.hour}:${p.minute}` };
}
function ngayLe(ngay = gioVN().ngay) {
  const cach = (ds) => ds.map((d) => (Date.parse(ngay) - Date.parse(d)) / 864e5);
  if (cach(TET).some((k) => k >= 0 && k <= 2)) return ['🧧', 'Chúc mừng Tết Nguyên Đán!', 'Vạn sự như ý, đạo hữu nhớ dành thời gian cho gia đình.', '#b3261e'];
  if (cach(TRUNG_THU).includes(0)) return ['🏮', 'Tết Trung Thu', 'Trăng tròn, nhớ ăn miếng bánh cùng người nhà.', '#a8520a'];
  return LE[ngay.slice(5)] ?? null;
}

// Dải giờ trên đầu cửa sổ; ngày lễ thì đổi màu và thêm lời nhắc
function veGio() {
  const d = document.createElement('div');
  d.id = 'ctv-gio';
  const ve = () => {
    const t = gioVN();
    const le = ngayLe(t.ngay);
    d.style.cssText = `padding:5px 10px;font-size:13px;border-bottom:1px solid #0002;${le ? `background:${le[3]};color:#fff` : ''}`;
    d.textContent = `🕒 ${t.gio} · ${t.hien} (GMT+7)${le ? ` — ${le[0]} ${le[1]} ${le[2]}` : ''}`;
  };
  ve();
  const hen = setInterval(ve, 20000);
  return { d, huy: () => clearInterval(hen) };
}

function nutNoi(tt) {
  document.getElementById('ctv-noi')?.remove();
  document.getElementById('ctv-cua-so')?.remove();
  const tao = (the, css, thuoc) => {
    const x = Object.assign(document.createElement(the), thuoc);
    x.style.cssText = css;
    return x;
  };
  const nut = tao('button', 'position:fixed;left:8px;bottom:96px;z-index:9998;width:38px;height:38px;padding:0;border-radius:50%;border:2px solid #f0c96a;background:#8e2f24;color:#ffe9b0;font-size:21px;line-height:1;box-shadow:0 3px 10px #0006;cursor:pointer;user-select:none', { id: 'ctv-noi', type: 'button', textContent: ngayLe()?.[0] ?? '☯' });
  // Nhắc ngày lễ một lần mỗi ngày
  const le = ngayLe();
  if (le && nho.doc('da_nhac', '') !== gioVN().ngay) {
    nho.ghi('da_nhac', gioVN().ngay);
    bao(tt, `${le[0]} ${le[1]} ${le[2]}`);
  }
  nut.setAttribute('aria-label', 'Mở Hệ thống nghịch thiên');
  let dong = null;
  const vuaKeo = keoDuoc(nut, nut, 'vi_tri_nut');
  nut.onclick = () => {
    if (vuaKeo()) return;
    if (dong) return dong();
    const cua = tao('div', `position:fixed;left:50%;top:10vh;transform:translateX(-50%);z-index:9999;width:min(96vw,540px);height:min(80vh,700px);display:flex;flex-direction:column;overflow:hidden;background:var(--giay,#f3ead7);color:var(--muc,#2b2620);border:2px solid var(--ctv-nhan,#8e2f24);border-radius:16px;box-shadow:0 10px 34px #0008;font-family:${FONT};font-size:15px;line-height:1.45`, { id: 'ctv-cua-so' });
    const dau = tao('div', 'display:flex;align-items:center;gap:4px;padding:6px 8px;background:var(--ctv-nhan,#8e2f24);color:#fff3d6;cursor:move;user-select:none');
    const nutDau = (chu, ten) => {
      const b = tao('button', 'min-width:32px;height:32px;border:1px solid #fff3d655;border-radius:8px;background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer', { type: 'button', textContent: chu });
      b.setAttribute('aria-label', ten);
      return b;
    };
    const tru = nutDau('−', 'Thu nhỏ');
    const pct = nutDau('100%', 'Về cỡ 100%');
    const cong = nutDau('+', 'Phóng to');
    const x = nutDau('✕', 'Đóng');
    dau.append(tao('strong', 'flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis', { textContent: '☯ Nghịch thiên' }), tru, pct, cong, x);
    const than = tao('div', 'flex:1;min-height:0;display:flex;overflow:hidden');
    const gio = veGio();
    cua.append(dau, gio.d, than);
    document.body.append(cua);
    apGiaoDien(cua);
    // Phần trăm chỉnh cỡ cả cửa sổ lẫn chữ bên trong
    let co = nho.doc('co', 100);
    const chinh = (moi) => {
      co = Math.max(60, Math.min(150, moi));
      pct.textContent = `${co}%`;
      than.style.zoom = co / 100;
      cua.style.width = `min(96vw,${5.4 * co}px)`;
      cua.style.height = `min(90vh,${(80 * co) / 100}vh)`;
      nho.ghi('co', co);
    };
    chinh(co);
    theoDoiNgonNgu(cua, tt);
    tru.onclick = () => chinh(co - 10);
    cong.onclick = () => chinh(co + 10);
    pct.onclick = () => chinh(100);
    keoDuoc(dau, cua, 'vi_tri_cua_so');
    const huy = veBang(than, tt);
    dong = () => {
      huy?.();
      gio.huy();
      cua.remove();
      dong = null;
    };
    x.onclick = dong;
  };
  document.body.append(nut);
}

// Thẻ đầu trang: linh thạch và một nút cải mệnh gộp ba việc
function veCaiMenh(tt) {
  const kit = tt.ui.kit;
  const khung = document.createElement('div');
  khung.className = 'ctv-page';
  const o = document.createElement('input');
  o.type = 'number';
  o.value = '10000';
  o.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  const lam = (viec) => () => {
    if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
    viec();
  };
  khung.append(
    kit.button({
      text: 'Nghịch thiên cải mệnh',
      kind: 'flat',
      onClick: lam(() => {
        tt.game.modAction(ID, 'tam_ma', { kieu: 'xoa' });
        tt.game.modAction(ID, 'tho', { id: '', so: 1000 });
        tt.game.modAction(ID, 'tang_minh', { kieu: 'dinh' });
        bao(tt, 'Cải mệnh: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh cảnh giới.');
      }),
    }),
    'Số linh thạch nhận thêm',
    o,
    kit.button({
      text: 'Nhận linh thạch',
      kind: 'flat',
      onClick: lam(() => {
        ketQua = '';
        tt.game.modAction(ID, 'linh_thach', { so: o.value });
        if (ketQua) bao(tt, ketQua);
      }),
    }),
  );
  return khung;
}

const BAC = ['Chưa xếp bậc', 'Phàm', 'Hoàng', 'Huyền', 'Địa', 'Thiên', 'Tiên', 'Thần', 'Nghịch Thiên'];
const LOAI = { dan_duoc: 'Đan dược', linh_duoc: 'Linh dược', nguyen_lieu: 'Nguyên liệu', yeu_tai: 'Yêu tài', cong_phap: 'Công pháp', phap_khi: 'Pháp khí', phu_luc: 'Phù lục', don_phuong: 'Đơn phương', tru_vat: 'Trữ vật', dung_cu: 'Dụng cụ', phuong_tien: 'Phương tiện', di_hoa: 'Dị hỏa', dac_san: 'Đặc sản', lenh_bai: 'Lệnh bài', tran_van: 'Trận văn', trung_thu: 'Trứng thú', tran_ban: 'Trận bàn', puppet_part: 'Linh kiện khôi lỗi', khac: 'Khác' };

// Màu theo bậc: nền đậm + chữ trắng nên đọc được cả giao diện sáng và tối
const MAU = ['#5f5a52', '#6b6b6b', '#8a6d0b', '#237047', '#1f5f9e', '#6d35a3', '#b35706', '#b3261e', '#a80f5c'];

const CACH_DUNG = {
  dan_duoc: 'Đan dược: mở Túi đồ, chọn viên đan rồi dùng. Đan uống nhiều dễ bị kháng thuốc, tác dụng giảm dần.',
  linh_duoc: 'Linh dược: giữ để luyện đan hoặc dùng cho việc cần dược liệu.',
  nguyen_lieu: 'Nguyên liệu: dùng khi luyện chế. Có đủ nguyên liệu và phương thì mới luyện được.',
  yeu_tai: 'Yêu tài: nguyên liệu lấy từ yêu thú, dùng để luyện chế hoặc bán.',
  cong_phap: 'Công pháp: mở Túi đồ để học hoặc trang bị. Trang bị xong mới có linh lực và chiêu.',
  phap_khi: 'Pháp khí: mở Túi đồ và trang bị. Chiêu của pháp khí dùng trong giao chiến.',
  phu_luc: 'Phù lục: mang theo trong túi, dùng khi giao chiến.',
  don_phuong: 'Đơn phương: dùng một lần để học công thức, sau đó luyện chế được món tương ứng.',
  tru_vat: 'Trữ vật: mang theo là tăng số ô túi. Chỉ món tốt nhất có tác dụng, không cộng dồn.',
  dung_cu: 'Dụng cụ luyện chế: giữ trong túi để làm nghề tương ứng.',
  phuong_tien: 'Phương tiện: có trong người thì đi lại nhanh hơn.',
  di_hoa: 'Dị hỏa: hỗ trợ luyện đan, luyện bảo. Chỉ món tốt nhất được tính.',
  trung_thu: 'Trứng thú: đem ấp để có linh thú.',
  tran_ban: 'Trận bàn: dùng để bày trận.',
  tran_van: 'Trận văn: lắp vào khôi lỗi.',
  puppet_part: 'Linh kiện khôi lỗi: lắp khi chế hoặc nâng cấp khôi lỗi.',
};

// Gom mọi điều game biết về món đồ thành từng mục dễ đọc
function giaiThich(tt, d) {
  const muc = [];
  const them = (ten, lay) => {
    try {
      const dong = [lay()].flat().filter(Boolean);
      if (dong.length) muc.push([ten, [...new Set(dong)]]);
    } catch {}
  };
  const mt = () => tt.core['character/describe'];
  const nv = tt.state().run?.nhanVat;
  them('Mô tả', () => d.mo_ta);
  them('Tác dụng khi dùng', () => mt().itemUseEffectLines(d, nv ? { nv, content: tt.content } : undefined));
  them('Khi giao chiến', () => (d.tran ? mt().describeCombatItem(d) : null));
  them('Khi bế quan', () => [d.tu_luyen && mt().cultivationPillEffect(d.tu_luyen), d.luyen_hoa && mt().refineCoreEffect(d.luyen_hoa)]);
  them('Khi đột phá', () => d.dot_pha && mt().breakthroughPillEffect(d.dot_pha));
  them('Chiêu đi kèm', () => d.chieu && mt().describeSkill(d.chieu));
  them('Chỉ số', () => [
    d.linh_luc && `Linh lực gốc mỗi lượt: ${d.linh_luc}`,
    d.tru_vat && `Thêm ${d.tru_vat} ô túi`,
    d.di_lai && `Tốc độ đi lại: ${d.di_lai}`,
    d.bay && 'Bay được',
    d.vuot_bien && 'Vượt biển được',
    d.di_hoa && `Cộng ${d.di_hoa} điểm luyện đan, luyện bảo`,
  ]);
  them('Cách dùng', () => [
    CACH_DUNG[d.loai] ?? 'Giữ trong túi. Game không ghi cách dùng riêng cho loại này.',
    d.tran && 'Dùng được ngay giữa trận đấu.',
    d.tu_luyen && 'Chọn viên này khi bế quan tu luyện.',
    d.luyen_hoa && 'Chọn khi bế quan để luyện hóa, mỗi năm một viên.',
    d.dot_pha && 'Chọn khi xung kích đại cảnh giới.',
    d.noi_tai && 'Có tác dụng ngay khi còn nằm trong túi.',
  ]);
  them('Yêu cầu và thông tin', () => [
    d.canh_gioi != null && `Hợp cảnh giới: ${tt.core['kernel/realms'].tenCanhGioi(d.canh_gioi, 0)}`,
    d.gia != null && `Giá gốc: ${d.gia.toLocaleString('vi-VN')} linh thạch`,
  ]);
  them('Công dụng khác, nơi cần đến', () => (nv ? tt.core['world/lookup'].itemUses(tt.game.readCtx(), d.id).map((x) => x.text) : null));
  return muc;
}

// Kho vật phẩm: bấm chọn bậc, tìm theo tên, chia trang để khỏi cuộn dài
function veKho(tt) {
  const khung = document.createElement('div');
  khung.className = 'ctv-page';
  const tao = (the, thuoc) => Object.assign(document.createElement(the), thuoc);
  const tim = tao('input', { type: 'search', placeholder: 'Tìm tên vật phẩm…' });
  const loai = tao('select', {});
  const so = tao('input', { type: 'number', min: '1', max: '999', value: '1' });
  for (const o of [tim, loai, so]) o.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 10px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';
  loai.append(new Option('Mọi loại', ''), ...Object.entries(LOAI).map(([id, t]) => new Option(t, id)));
  const hang = tao('div', { className: 'ctv-hang' });
  hang.append(loai, tao('span', { textContent: 'SL' }), so);
  const chip = tao('div', { className: 'ctv-bac' });
  const ds = tao('div', { className: 'ctv-kho' });
  const trangTh = tao('div', { className: 'ctv-trang' });
  const lui = tao('button', { type: 'button', textContent: '‹ Trước' });
  const toi = tao('button', { type: 'button', textContent: 'Sau ›' });
  const dem = tao('small', {});
  trangTh.append(lui, dem, toi);
  const MOI = 8;
  let bac = null;
  let trang = 0;
  let dangXem = null;
  const ve = () => {
    const chu = boDau(tim.value.trim());
    const hop = [...(tt.content.items?.values() ?? [])]
      .filter((d) => (!chu || boDau(d.ten).includes(chu)) && (!loai.value || d.loai === loai.value));
    const loc = hop
      .filter((d) => bac === null || (d.pham_cap ?? 0) === bac)
      .sort((a, b) => (b.pham_cap ?? 0) - (a.pham_cap ?? 0) || a.ten.localeCompare(b.ten, 'vi'));
    chip.replaceChildren(...[null, 8, 7, 6, 5, 4, 3, 2, 1, 0].flatMap((p) => {
      const n = p === null ? hop.length : hop.filter((d) => (d.pham_cap ?? 0) === p).length;
      if (p === 0 && !n) return [];
      const b = tao('button', { type: 'button', textContent: `${p === null ? 'Tất cả' : BAC[p]} ${n}` });
      b.style.setProperty('--mau', p === null ? '#8e2f24' : MAU[p]);
      b.setAttribute('aria-pressed', String(bac === p));
      b.onclick = () => {
        bac = p;
        trang = 0;
        ve();
      };
      return [b];
    }));
    const soTrang = Math.max(1, Math.ceil(loc.length / MOI));
    trang = Math.min(trang, soTrang - 1);
    ds.replaceChildren(...loc.slice(trang * MOI, (trang + 1) * MOI).map((d) => {
      const p = d.pham_cap ?? 0;
      const dong = tao('div', { className: 'ctv-mon', title: d.mo_ta ?? '' });
      dong.style.setProperty('--mau', MAU[p] ?? MAU[0]);
      const chuMon = tao('div', {});
      const phu = tao('small', {});
      phu.append(tao('b', { textContent: BAC[p] ?? `Bậc ${p}` }), ` ${LOAI[d.loai] ?? d.loai}`);
      chuMon.append(tao('strong', { textContent: d.ten }), phu);
      chuMon.append(tao('em', { textContent: dangXem === d.id ? '▲ Ẩn giải thích' : '▼ Bấm để xem tác dụng và cách dùng' }));
      chuMon.tabIndex = 0;
      chuMon.setAttribute('role', 'button');
      chuMon.setAttribute('aria-expanded', String(dangXem === d.id));
      chuMon.onclick = () => {
        dangXem = dangXem === d.id ? null : d.id;
        ve();
      };
      chuMon.onkeydown = (e) => e.key === 'Enter' && chuMon.onclick();
      const nut = tao('button', { type: 'button', textContent: 'Lấy' });
      nut.onclick = () => {
        if (!tt.state().run) return bao(tt, 'Chưa vào kiếp nào.');
        ketQua = '';
        tt.game.modAction(ID, 'lay_do', { id: d.id, so: so.value });
        if (ketQua) bao(tt, ketQua);
      };
      dong.append(chuMon, nut);
      if (dangXem === d.id) {
        const bang = tao('div', { className: 'ctv-giai' });
        for (const [ten, cac] of giaiThich(tt, d)) {
          const ul = tao('ul', {});
          ul.append(...cac.map((c) => tao('li', { textContent: c })));
          bang.append(tao('h5', { textContent: ten }), ul);
        }
        dong.append(bang);
      }
      return dong;
    }));
    if (!loc.length) ds.textContent = 'Không tìm thấy. Thử từ ngắn hơn hoặc bấm Tất cả.';
    dem.textContent = `Trang ${trang + 1}/${soTrang} · ${loc.length} món`;
    lui.disabled = trang === 0;
    toi.disabled = trang === soTrang - 1;
  };
  lui.onclick = () => {
    trang--;
    ve();
  };
  toi.onclick = () => {
    trang++;
    ve();
  };
  tim.oninput = loai.onchange = () => {
    trang = 0;
    ve();
  };
  khung.append(tim, chip, hang, trangTh, ds);
  ve();
  return khung;
}

function veBang(el, tt) {
  const kit = tt.ui.kit;
  const chon = document.createElement('select');
  const tin = document.createElement('div');
  const so = document.createElement('input');
  so.type = 'number';
  so.min = '1';
  so.value = '1000';
  for (const o of [chon, so]) o.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)';

  const lam = (kieu) => {
    const id = chon.value || undefined;
    goi(tt, id ? 'tang_npc' : 'tang_minh', { id, kieu, so: so.value });
  };
  const nut = (text, kieu) => kit.button({ text, kind: 'flat', onClick: () => lam(kieu) });
  const nutDotPha = nut('Đột phá đại cảnh giới', 'dot_pha');
  const hang = document.createElement('div');
  hang.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
  hang.append(nut('Cộng số trên', 'so'), nut('Lên 1 tầng', 'tang'), nut('Lên đỉnh', 'dinh'), nutDotPha);
  const banThan = veBanThan(tt);
  // Hảo cảm của người đang chọn
  const hc = document.createElement('div');
  const tinHc = document.createElement('div');
  const soHc = document.createElement('input');
  soHc.type = 'number';
  soHc.value = '20';
  soHc.style.cssText = so.style.cssText;
  const nutHc = (text, kieu) =>
    kit.button({
      text,
      kind: 'flat',
      onClick: () => {
        tt.game.modAction(ID, 'hao_cam', { id: chon.value, kieu, so: soHc.value });
        ve();
      },
    });
  hc.append(kit.section({ title: 'Hảo cảm (-100 đến 100)' }), tinHc, soHc, nutHc('Cộng', 'cong'), nutHc('Trừ', 'tru'), nutHc('Đặt bằng', 'dat'));
  // Tỏ lòng và cầu tự với người đang chọn
  const duyen = document.createElement('div');
  const nhanO = (text, o) => {
    const l = document.createElement('label');
    l.style.cssText = 'display:block;margin-top:4px';
    l.append(text, o);
    return l;
  };
  const oPct = () => {
    const o = document.createElement('input');
    o.type = 'number';
    o.min = '1';
    o.max = '100';
    o.value = '100';
    o.style.cssText = so.style.cssText;
    return o;
  };
  const oTick = (text) => {
    const o = document.createElement('input');
    o.type = 'checkbox';
    o.checked = true;
    const l = document.createElement('label');
    l.style.cssText = 'display:block;margin:6px 0';
    l.append(o, ' ' + text);
    return [o, l];
  };
  const tlTl = oPct();
  const tlCt = oPct();
  const [daoLu, nhanDaoLu] = oTick('Thành công thì kết đạo lữ luôn');
  const [sinhNgay, nhanSinh] = oTick('Sinh ngay, không chờ một năm');
  const nutDuyen = (text, hanhDong, args) =>
    kit.button({
      text,
      kind: 'flat',
      onClick: () => {
        ketQua = '';
        tt.game.modAction(ID, hanhDong, args());
        if (ketQua) bao(tt, ketQua);
        ve();
      },
    });
  const gioi = document.createElement('select');
  gioi.style.cssText = so.style.cssText;
  gioi.append(new Option('Nữ', 'nu'), new Option('Nam', 'nam'));
  const [boQua, nhanBoQua] = oTick('Bỏ qua thù ghét (tộc, tông, môn quy)');
  duyen.append(
    kit.section({ title: 'Đổi giới tính' }),
    gioi,
    nutDuyen('Đổi giới tính', 'gioi_tinh', () => ({ id: chon.value, gioiTinh: gioi.value })),
    kit.section({ title: 'Quan hệ (làm ngay)' }),
    kit.button({ text: 'Kết giao ngay', kind: 'flat', onClick: () => lamQuanHe(tt, 'ket_giao', chon.value) }),
    kit.button({ text: 'Thu đệ tử ngay', kind: 'flat', onClick: () => lamQuanHe(tt, 'thu_de_tu', chon.value) }),
    kit.section({ title: 'Tỏ lòng' }),
    nhanO('Tỉ lệ thành công (%)', tlTl),
    nhanDaoLu,
    nhanBoQua,
    nutDuyen('Tỏ lòng ngay', 'to_long', () => ({ id: chon.value, tiLe: tlTl.value, daoLu: daoLu.checked, boQua: boQua.checked })),
    kit.section({ title: 'Cầu tự (với đạo lữ)' }),
    nhanO('Tỉ lệ có con (%)', tlCt),
    nhanSinh,
    nutDuyen('Cầu tự ngay', 'cau_tu', () => ({ id: chon.value, tiLe: tlCt.value, sinhNgay: sinhNgay.checked })),
    nutDuyen('Dùng % này cho nút Cầu tự của game', 'ti_le_cau_tu', () => ({ so: tlCt.value })),
    nutDuyen('Trả nút của game về gốc', 'ti_le_cau_tu', () => ({ so: null })),
  );
  const hoi = veHoiSinh(tt);
  // Thiên Môn cho người đang chọn (trống = bản thân)
  const cong = document.createElement('div');
  cong.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
  cong.append(
    kit.button({ text: 'Mở đường trên Hóa Thần', kind: 'flat', onClick: () => moCong(tt, chon.value, true) }),
    kit.button({ text: 'Đóng đường trên Hóa Thần', kind: 'flat', onClick: () => moCong(tt, chon.value, false) }),
  );
  const ma = veTamMa(tt);
  const troi = veThienMon(tt);
  const nhieu = veNhieu(tt);
  const oNguoi = boChon(tt, chon);
  // Chia thành 4 thẻ để khỏi phải cuộn một bảng dài
  const css = document.createElement('style');
  css.textContent = `
.ctv{display:flex;flex-direction:column;gap:10px}
.ctv-tabs{position:sticky;top:0;z-index:2;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:12px;background:var(--giay,#f3ead7);border:1px solid var(--vien-hud,#cbb994)}
.ctv-tabs button{min-height:40px;border:0;border-radius:8px;background:transparent;color:var(--muc,#2b2620);font:inherit;font-weight:600;cursor:pointer}
.ctv-tabs button[aria-selected=true]{background:var(--ctv-nhan,#8e2f24);color:#fff8ea}
.ctv-page{display:flex;flex-direction:column;gap:8px}
.ctv-page[hidden]{display:none}
.ctv select,.ctv input:not([type=checkbox]){min-height:40px;border-radius:8px!important;border:1px solid var(--vien-hud,#cbb994)!important}
.ctv input[type=checkbox]{width:18px;height:18px;vertical-align:-3px;accent-color:var(--ctv-nhan,#8e2f24)}
.ctv-loc{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
.ctv-loc button,.ctv-ds button{border:1px solid var(--vien-hud,#cbb994);background:transparent;color:inherit;font:inherit;cursor:pointer}
.ctv-loc button{border-radius:99px;padding:5px 11px}
.ctv-loc button[aria-pressed=true]{background:var(--ctv-nhan,#8e2f24);border-color:var(--ctv-nhan,#8e2f24);color:#fff8ea}
.ctv-ds{display:flex;flex-direction:column;gap:4px;max-height:260px;overflow:auto}
.ctv-ds button{flex:none;display:flex;flex-direction:column;text-align:left;padding:7px 10px;border-radius:8px}
.ctv-ds button[aria-pressed=true]{border:2px solid var(--ctv-nhan,#8e2f24);background:color-mix(in srgb,var(--ctv-nhan,#8e2f24) 12%,transparent)}
.ctv-ds small{opacity:.75}
.ctv [hidden]{display:none!important}
.ctv .ctv-tabs .ctv-them{grid-column:1/-1;justify-self:end;min-height:24px;padding:0 10px;font-size:12px;font-weight:600;opacity:.8}
.ctv-phu-the{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,1fr);gap:4px;border-top:1px dashed var(--vien-hud,#cbb994);padding-top:4px}
.ctv-seg{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.ctv-hang-nut{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}
.ctv-hang-nut button{min-height:38px}
.ctv-the h5{margin:12px 0 4px;font-size:13px;opacity:.7;text-transform:uppercase}
.ctv .ctv-seg button,.ctv .ctv-loc button{min-height:34px}
.ctv-cung{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:14px 10px;border-radius:14px;background:linear-gradient(160deg,#5a1f18,#8e2f24);color:#fff3d6;border:1px solid #e0b45a}
.ctv-cung>b{font-size:19px}
.ctv-huy{background:#f0c96a;color:#3a1a10;border-radius:99px;padding:2px 14px;font-weight:700}
.ctv-o3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:100%}
.ctv-so{display:flex;flex-direction:column;background:#0003;border-radius:8px;padding:6px 4px}
.ctv-muc{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.ctv .ctv-muc button{min-height:36px;border:1px solid var(--vien-hud,#cbb994);border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer}
.ctv .ctv-muc button[aria-pressed=true]{background:#8e2f24;border-color:#8e2f24;color:#fff8ea;font-weight:700}
.ctv-bacq{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--vien-hud,#cbb994);border-radius:10px}
.ctv-bacq.dang{border:2px solid #c9a24a;background:#c9a24a22}
.ctv-bacq>small{flex:1;min-width:120px;opacity:.8}
.ctv-dong{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px dashed #8884}
.ctv-dong>b{text-align:right}
.ctv-gap{flex-basis:100%;width:100%;border-top:1px dashed #8886;padding-top:6px;line-height:1.6}
.ctv-gap summary{cursor:pointer;font-weight:700}
.ctv-gap h5{margin:8px 0 2px}
.ctv-boss{flex-wrap:wrap}
.ctv-trum,.ctv-trum *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif;letter-spacing:normal;text-shadow:none}
.ctv-trum{display:flex;flex-direction:column;gap:10px;width:100%;padding:12px;border-radius:16px;background:var(--giay,#f6efdf);color:var(--muc,#2b2620);border:1px solid var(--vien-hud,#cbb994);box-shadow:0 4px 14px #0003;text-align:left}
.ctv-trum header{display:flex;gap:12px;align-items:center}
.ctv-trum header img,.ctv-trum header .ctv-mat{flex:none;width:84px;height:104px;object-fit:cover;border-radius:12px;border:2px solid #8e2f24;display:flex;align-items:center;justify-content:center;font-size:40px}
.ctv-trum header>div{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:5px}
.ctv-trum h4{margin:0;font-size:18px;line-height:1.3;font-weight:700}
.ctv-cap{background:#8e2f24;color:#fff3dc;border-radius:99px;padding:2px 10px;font-size:12px;font-weight:600;line-height:1.5}
.ctv-trum header small{font-size:13px;opacity:.75;line-height:1.4}
.ctv .ctv-trum>.ctv-chinh{width:100%;min-height:42px;border-radius:12px}
.ctv-boss-tab{display:flex;gap:6px}
.ctv .ctv-boss-tab button{flex:1;min-height:38px;border:1px solid var(--vien-hud,#cbb994);border-radius:10px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ctv .ctv-boss-tab button[aria-expanded=true]{background:#8e2f24;border-color:#8e2f24;color:#fff3dc}
.ctv-bang{display:flex;flex-direction:column;gap:10px;font-size:14.5px;line-height:1.65}
.ctv-bang section{border-left:3px solid #8e2f24;padding:2px 0 2px 12px}
.ctv-bang h6{margin:0 0 2px;font-size:13px;font-weight:700;color:#a8402f}
.ctv-bang p{margin:0}
.ctv-giua{align-items:center;text-align:center}
.ctv-loi{position:relative;padding:12px 14px;border-radius:14px 14px 14px 3px;background:#8e2f2418;border:1px solid #8e2f2455;font-style:italic}
.ctv-hc{display:flex;justify-content:space-between;font-size:13px}
.ctv-hc b{color:#c0392b}
.ctv-hc-vach{height:8px;border-radius:99px;background:#8883;overflow:hidden}
.ctv-hc-vach i{display:block;height:100%;background:linear-gradient(90deg,#c0392b,#f08a7e)}
.ctv-luoi{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ctv .ctv-o-tt{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;min-height:84px;border:1px solid var(--vien-hud,#cbb994);border-radius:12px;background:transparent;color:inherit;cursor:pointer;text-align:center;line-height:1.35}
.ctv .ctv-o-tt span{font-size:22px}
.ctv .ctv-o-tt b{font-size:13.5px}
.ctv .ctv-o-tt small{font-size:11.5px;opacity:.7}
.ctv .ctv-o-tt:not(:disabled):hover{border-color:#8e2f24;background:#8e2f2412}
.ctv .ctv-o-tt:disabled{opacity:.45;cursor:default}
.ctv .ctv-muc4{grid-template-columns:repeat(4,1fr)}
.ctv-card{border:1px solid var(--vien-hud,#cbb994);border-radius:12px;padding:0 10px}
.ctv-card[open]{padding-bottom:10px}
.ctv-card>summary{padding:11px 0;font-weight:700;cursor:pointer}
.ctv-card:has(>summary+[style*="display: none"]:last-child){display:none}
.ctv-chon{width:100%;min-height:46px;border-radius:10px;border:2px solid var(--ctv-nhan,#8e2f24);background:color-mix(in srgb,var(--ctv-nhan,#8e2f24) 12%,transparent);color:inherit;font:inherit;font-weight:700;cursor:pointer}
.ctv,.ctv *{font-family:${FONT};letter-spacing:normal}
.ctv-bac{display:flex;flex-wrap:wrap;gap:5px}
.ctv-bac button{border:2px solid var(--mau);border-radius:99px;padding:3px 10px;background:transparent;color:inherit;font-size:13px;font-weight:600;cursor:pointer}
.ctv-bac button[aria-pressed=true]{background:var(--mau);color:#fff}
.ctv-hang{display:grid;grid-template-columns:1fr auto 80px;gap:8px;align-items:center}
.ctv-trang{display:flex;justify-content:space-between;align-items:center}
.ctv-trang button{min-height:36px;padding:0 14px;border:1px solid var(--vien-hud,#cbb994);border-radius:8px;background:transparent;color:inherit;cursor:pointer}
.ctv-trang button:disabled{opacity:.35}
.ctv-kho{display:flex;flex-direction:column;gap:6px}
.ctv-giai{flex-basis:100%;border-top:1px dashed var(--mau);padding-top:4px;font-size:14px;line-height:1.6}
.ctv-giai h5{margin:8px 0 2px;font-size:14px}
.ctv-giai ul{margin:0;padding-left:18px}
.ctv-mon>div:first-child{cursor:pointer}
.ctv-mon{flex-wrap:wrap;display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--mau);border-left:7px solid var(--mau);border-radius:10px;background:color-mix(in srgb,var(--mau) 10%,transparent)}
.ctv-mon>div:not(.ctv-giai){flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ctv-mon b{display:inline-block;background:var(--mau);color:#fff;border-radius:5px;padding:0 7px;font-size:12px}
.ctv-mon em{font-size:12px;font-style:normal;opacity:.7}
.ctv-mon button{min-height:38px;padding:0 16px;border:0;border-radius:8px;background:var(--mau);color:#fff;font-weight:700;cursor:pointer}
.ctv-giup{font-size:13px;margin-bottom:6px}
.ctv-giup summary{cursor:pointer;opacity:.8}
.ctv-giup ul{margin:4px 0;padding-left:18px;line-height:1.6}
.ctv-hon{display:flex;flex-direction:column;align-items:center;text-align:center;padding:16px 10px;border-radius:12px;background:linear-gradient(160deg,#2b2545,#4a3560);color:#f4ecff}
.ctv-hon b{font-size:19px}
.ctv-mo{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:10px;border:1px solid var(--vien-hud,#cbb994);border-left:6px solid #6d4a94;border-radius:10px}
.ctv-mo>div{flex:1;min-width:130px;display:flex;flex-direction:column}
.ctv-mo>ul{flex-basis:100%;margin:4px 0 0;padding-left:18px;font-size:14px;line-height:1.6}
.ctv .ctv-chinh,.ctv .ctv-phu{min-height:38px;padding:0 12px;border-radius:8px;font:inherit;cursor:pointer}
.ctv .ctv-chinh{border:0;background:#6d4a94;color:#fff;font-weight:700}
.ctv .ctv-chinh:disabled{opacity:.4}
.ctv .ctv-phu{border:1px solid var(--vien-hud,#cbb994);background:transparent;color:inherit;font-size:13px}
.ctv button:focus-visible{outline:2px solid var(--ctv-nhan,#8e2f24);outline-offset:2px}
${CSS_THEM}`;
  css.textContent += CSS_CHAT;
  const goc = document.createElement('div');
  goc.className = 'ctv';
  function the(ten, mo, ...con) {
    const d = document.createElement('details');
    d.className = 'ctv-card';
    d.open = mo;
    const t = document.createElement('summary');
    t.textContent = ten;
    d.append(t, ...con);
    if (GIUP[ten]) t.after(giup(ten));
    return d;
  }
  const nv = veNhanVat(tt);
  const nl = veNguLinh(tt);
  const gdien = veGiaoDien(goc, tt);
  const matNa = veMatNa(tt);
  const trieu = veTrieu(tt);
  const quen = veQuen(tt);
  const hoSo = veHoSo(tt);
  const NHOM_MUC = [
    ['Bản thân', 'nguoi', [['Nhân vật', [nv.khung]], ['Hồ sơ', [hoSo.khung]], ['Cải mệnh', [the('Thiên Đạo ban thưởng', true, veCaiMenh(tt)), the('Thọ nguyên và linh căn', true, veThoCan(tt, () => ''))]], ['Tu luyện', [banThan.khung]], ['Tâm ma', [ma.khung]]]],
    ['Nhân mạch', 'nhom', [['Quen biết', [quen.khung]], ['Từng người', [chon, oNguoi.khung, tin,
      the('Tu vi và cảnh giới', true, so, hang, cong),
      the('Thọ nguyên và linh căn', false, veThoCan(tt, () => chon.value)),
      the('Hảo cảm', false, hc),
      the('Tỉ lệ đột phá', false, veTiLe(tt, () => [chon.value])),
      the('Tình duyên, cầu tự, giới tính', false, duyen)]], ['Nhiều người', [giup('Nhiều người'), nhieu.khung, the('Tỉ lệ đột phá cho người đã tick', false, veTiLe(tt, () => nhieu.ids()))]], ['Hồi sinh', [hoi.khung]]]],
    ['Ngự linh', 'thu', [['Ngự linh', [nl.khung]]]],
    ['Tài vật', 'tui', [['Vật phẩm', [veKho(tt)]]]],
    ['Triều đình', 'vuong', [['Hoàng tộc', [trieu.khung]]]],
    ['Thêm', 'them', [['Giao diện', [gdien.khung]], ['Đánh boss', [matNa.khung]], ['Thiên Môn', [giup('Thiên Môn'), troi.khung]], ['Hướng dẫn', [veHuongDan(tt)]]]],
  ];
  const cot = tao('div', { className: 'ctv-cot' });
  const noiDung = tao('div', { className: 'ctv-noidung' });
  const chonTrong = (ds, i) => ds.forEach(([b, p], j) => {
    b.setAttribute('aria-selected', String(i === j));
    p.hidden = i !== j;
  });
  const nhomDs = NHOM_MUC.map(([ten, hinh, con], i) => {
    const nut = tao('button', { type: 'button', onclick: () => { chonTrong(nhomDs, i); noiDung.scrollTop = 0; } });
    nut.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HINH[hinh]}"/></svg>`;
    nut.append(tao('span', { textContent: ten }));
    const hangThe = tao('div', { className: 'ctv-tabs' });
    const khoi = tao('div', { className: 'ctv-page' }, hangThe);
    const the2 = con.map(([t, noi], j) => {
      const b = tao('button', { type: 'button', textContent: t, onclick: () => chonTrong(the2, j) });
      const p = tao('div', { className: 'ctv-page' }, ...noi);
      hangThe.append(b);
      khoi.append(p);
      return [b, p];
    });
    hangThe.hidden = con.length < 2;
    chonTrong(the2, 0);
    cot.append(nut);
    noiDung.append(khoi);
    return [nut, khoi];
  });
  chonTrong(nhomDs, 0);
  goc.append(cot, noiDung);
  el.append(css, goc);
  ttUI = tt;
  apGiaoDien(goc);
  const thoiDich = theoDoiNgonNgu(el.closest('#ctv-cua-so') ?? goc, tt);

  let dau = '';
  const ve = () => {
    hoi.ve();
    ma.ve();
    troi.ve();
    nhieu.ve();
    nv.ve();
    nl.ve();
    gdien.ve();
    matNa.ve();
    trieu.ve();
    quen.ve();
    hoSo.ve();
    const run = tt.state().run;
    if (!run) return void (tin.textContent = 'Chưa vào kiếp nào.');
    const ds = Object.entries(run.npc)
      .filter(([, n]) => n.song && !n.chuaGap)
      .sort((a, b) => a[1].ten.localeCompare(b[1].ten, 'vi'));
    const moi = ds.map(([id, n]) => `${id}:${n.ten}`).join();
    if (moi !== dau || !chon.options.length) {
      dau = moi;
      const cu = chon.value;
      chon.replaceChildren(new Option('Bản thân', ''), ...ds.map(([id, n]) => new Option(n.ten, id)));
      chon.value = ds.some(([id]) => id === cu) ? cu : '';
    }
    oNguoi.ve();
    const x = chon.value ? run.npc[chon.value] : run.nhanVat;
    tin.textContent = `${trangThai(tt, x)} · Đường trên Hóa Thần: ${daMo(run, chon.value) ? 'đã mở' : 'đóng'}`;
    nutDotPha.style.display = chon.value ? '' : 'none';
    hc.style.display = chon.value ? '' : 'none';
    duyen.style.display = chon.value ? '' : 'none';
    if (chon.value) tinHc.textContent = `Hảo cảm hiện tại: ${x.haoCam}`;
    banThan.veHp();
  };
  chon.onchange = ve;
  ve();
  const huy = tt.subscribe(ve);
  return () => {
    thoiDich();
    huy?.();
  };
}

// ——— Giao diện ———
const GD_GOC = { nen: 'game', nhan: '#8e2f24', ngu: 'vi', anh: '', ro: 25 };
const giaoDien = () => ({ ...GD_GOC, ...nho.doc('giao_dien', {}) });
const MAU_NHAN = [['#8e2f24', 'Đỏ son'], ['#b3261e', 'Đỏ tươi'], ['#b35706', 'Cam'], ['#8a6d0b', 'Vàng kim'], ['#6b4a2f', 'Nâu'], ['#237047', 'Lục'], ['#0f766e', 'Ngọc'], ['#1f5f9e', 'Lam'], ['#33428f', 'Chàm'], ['#6d35a3', 'Tím'], ['#a8326a', 'Hồng'], ['#3f3f46', 'Mực']];
const HINH = {
  vuong: 'M3 8l4 4 5-7 5 7 4-4-2 11H5zM5 21h14',
  nguoi: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  nhom: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M18 14c3 .5 4 2.500 4 5',
  thu: 'M7 10a2 2 0 100-4 2 2 0 000 4zM17 10a2 2 0 100-4 2 2 0 000 4zM12 8a2 2 0 100-4 2 2 0 000 4zM12 12c-3 0-6 4-5 6s3 1 5 1 4 1 5-1-2-6-5-6z',
  tui: 'M5 9h14l-1 11H6zM9 9V7a3 3 0 016 0v2',
  them: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
};
let ttUI = null;
// Ảnh của bản thân hoặc NPC, lấy đúng ảnh game (và mod ảnh) đang dùng
function anhNen() {
  const { anh } = giaoDien();
  if (!anh) return '';
  if (anh === 'may') return nho.doc('anh_may', '');
  try {
    const run = ttUI.state().run;
    if (anh === 'me') {
      const v = run.nhanVat;
      return ttUI.src?.['hud/art/combatArt']?.playerPortrait(v.canhGioi, v.gioiTinh) ?? '';
    }
    const id = anh.slice(4);
    const n = run.npc[id];
    let tuoi = Math.floor((n.namMat ?? run.nam) - n.namSinh);
    tuoi = ttUI.core['character/appearance']?.npcFaceAge?.(n, tuoi) ?? tuoi;
    return ttUI.assets.npcFace(n.faceKey ?? id, n.gioiTinh ?? 'nam', tuoi, n.danhPhan) ?? '';
  } catch {
    return '';
  }
}
const NEN = {
  sang: { '--giay': '#ffffff', '--muc': '#1c1c1e', '--vien-hud': '#d4d4d8', '--ctv-o': '#f4f4f5', '--ctv-chu': '#1c1c1e' },
  toi: { '--giay': '#121214', '--muc': '#ececee', '--vien-hud': '#3a3a40', '--ctv-o': '#1f1f23', '--ctv-chu': '#ececee' },
};
function apGiaoDien(goc) {
  const gd = giaoDien();
  for (const x of [goc, document.getElementById('ctv-cua-so')]) {
    if (!x) continue;
    x.dataset.ctvNen = gd.nen;
    for (const k of Object.keys(NEN.toi)) NEN[gd.nen] ? x.style.setProperty(k, NEN[gd.nen][k]) : x.style.removeProperty(k);
    x.style.setProperty('--ctv-nhan', gd.nhan);
    const url = anhNen();
    x.style.setProperty('--ctv-anh', url ? `url("${String(url).replace(/["\\\n]/g, encodeURIComponent)}")` : 'none');
    x.style.setProperty('--ctv-mo', `${100 - gd.ro}%`);
    if (x.id === 'ctv-cua-so') x.style.colorScheme = gd.nen === 'toi' ? 'dark' : 'light';
  }
}

const CSS_THEM = `
.ctv-tabs{box-shadow:0 4px 12px #0002}
.ctv-card{box-shadow:0 1px 4px #0001}
.ctv:is([data-ctv-nen=toi],[data-ctv-nen=sang]){background:var(--giay);color:var(--muc)}
.ctv:is([data-ctv-nen=toi],[data-ctv-nen=sang]) :is(h1,h2,h3,h4,h5,summary,label,p,span,small,strong){color:inherit}
.ctv:is([data-ctv-nen=toi],[data-ctv-nen=sang]) button:not(.ctv-chinh,.ctv-mau,[aria-selected=true],[aria-pressed=true]){color:var(--muc)!important;background:var(--ctv-o)!important;border:1px solid var(--vien-hud)}
.ctv .ctv-mon button{background:var(--mau)!important;color:#fff!important}
.ctv .ctv-tabs button[aria-selected=true],.ctv .ctv-loc button[aria-pressed=true]{background:var(--ctv-nhan,#8e2f24);color:#fff}
.ctv-o2{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.ctv-o2 label{display:flex;flex-direction:column;font-size:13px;min-width:0}
.ctv-o2 :is(input,select){width:100%;box-sizing:border-box;padding:6px 8px;font:inherit;color:var(--ctv-chu,#222);background:var(--ctv-o,#fff)}
.ctv-the{border:1px solid var(--vien-hud,#cbb994);border-top:4px solid var(--ctv-nhan,#8e2f24);border-radius:14px;padding:12px}
.ctv-the h4{margin:0 0 4px;font-size:19px}
.ctv-thanh{height:8px;border-radius:9px;background:#8884;overflow:hidden;margin:6px 0 10px}
.ctv-thanh i{display:block;height:100%;background:var(--ctv-nhan,#8e2f24)}
.ctv{flex-direction:row;gap:0;flex:1;min-width:0;min-height:420px}
#ctv-cua-so .ctv{min-height:0}
.ctv-cot{flex:none;width:70px;display:flex;flex-direction:column;gap:4px;padding:6px 4px;overflow:auto;border-right:1px solid var(--vien-hud,#cbb994);background:var(--giay,#f3ead7)}
.ctv .ctv-cot button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 2px;border:0!important;border-top:3px solid transparent!important;border-radius:10px;background:transparent!important;color:var(--muc,#2b2620)!important;font:inherit;font-size:12px;line-height:1.2;cursor:pointer}
.ctv-cot svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.ctv .ctv-cot button[aria-selected=true]{border-top-color:var(--ctv-nhan,#8e2f24)!important;background:color-mix(in srgb,var(--ctv-nhan,#8e2f24) 14%,transparent)!important;font-weight:700}
.ctv-noidung{flex:1;min-width:0;overflow:auto;padding:0 10px 14px;background-image:linear-gradient(color-mix(in srgb,var(--giay,#f3ead7) var(--ctv-mo,75%),transparent),color-mix(in srgb,var(--giay,#f3ead7) var(--ctv-mo,75%),transparent)),var(--ctv-anh,none);background-size:auto,contain;background-position:center;background-repeat:no-repeat}
.ctv .ctv-noidung .ctv-tabs{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:0;margin:0 -10px;padding:0 6px;border:0;border-bottom:1px solid var(--vien-hud,#cbb994);border-radius:0;box-shadow:none;background:var(--giay,#f3ead7)}
.ctv .ctv-noidung .ctv-tabs button{flex:1;min-height:42px;padding:4px 6px;border:0!important;border-bottom:3px solid transparent!important;border-radius:0;background:transparent!important;color:var(--muc,#2b2620)!important;font:inherit;font-size:13px;cursor:pointer}
.ctv .ctv-noidung .ctv-tabs button[aria-selected=true]{border-bottom-color:var(--ctv-nhan,#8e2f24)!important;background:color-mix(in srgb,var(--ctv-nhan,#8e2f24) 12%,transparent)!important;font-weight:700}
.ctv-noidung .ctv-page button:not(.ctv-chinh,.ctv-chon,.ctv-mau,[aria-pressed],[aria-selected]){min-height:36px;margin:2px;padding:0 14px;border:1px solid var(--ctv-nhan,#8e2f24);border-radius:99px;cursor:pointer}
.ctv .ctv-noidung .ctv-chinh{border:0;border-radius:99px;min-height:40px;background:var(--ctv-nhan,#8e2f24)!important;color:#fff!important}
.ctv-noidung input,.ctv-noidung select{max-width:100%}
.ctv-noidung input[type=range]{accent-color:var(--ctv-nhan,#8e2f24)}
.ctv-noidung .ctv-the{margin-top:2px}
.ctv-dai-mau{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}
.ctv .ctv-noidung button.ctv-mau{width:32px;height:32px;border-radius:50%;border:2px solid #fff8!important;cursor:pointer}
.ctv .ctv-noidung button.ctv-mau.ctv-dang{outline:3px solid var(--muc,#2b2620);outline-offset:1px}
.ctv-boss{display:grid;grid-template-columns:72px 1fr;gap:8px 10px;align-items:start}
.ctv-boss img,.ctv-boss .ctv-mat{width:72px;height:90px;object-fit:cover;border-radius:10px}
.ctv-boss .ctv-mat{display:flex;align-items:center;justify-content:center;font-size:38px;background:#8882}
.ctv-boss h4{margin:0;font-size:16px}
.ctv-boss small{display:block;margin-top:4px;opacity:.75}
.ctv .ctv-noidung .ctv-boss .ctv-chinh{grid-column:1/-1}
.ctv-quan{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;padding:4px 0;border-top:1px dashed var(--vien-hud,#cbb994)}
.ctv-gon{padding:8px 10px}
.ctv .ctv-noidung button.ctv-nguoi{display:flex;flex-direction:column;align-items:flex-start;width:100%;margin:0;padding:2px 0;border:0!important;border-radius:0;background:transparent!important;color:inherit!important;text-align:left;font:inherit;cursor:pointer}
.ctv-nguoi small{opacity:.75}
.ctv-nut3{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin-top:6px}
.ctv-su{display:grid;grid-template-columns:82px 1fr;gap:8px;padding:6px 2px;border-bottom:1px dashed var(--vien-hud,#cbb994)}
.ctv-xem{display:block;max-width:100%;max-height:200px;margin:8px auto 0;border-radius:10px}`;

const tao = (the, thuoc = {}, ...con) => {
  const x = Object.assign(document.createElement(the), thuoc);
  x.append(...con);
  return x;
};
const oChon = (ds, gt) => {
  const s = tao('select', {}, ...ds.map(([v, t]) => new Option(t, v)));
  if (gt !== undefined) s.value = String(gt);
  return s;
};
const oNhap = (value, type = 'number') => tao('input', { type, value });
const nhanCho = (chu, o) => tao('label', {}, chu, o);
const nutBam = (chu, onclick, chinh) => tao('button', { type: 'button', textContent: chu, onclick, className: chinh ? 'ctv-chinh' : 'ctv-phu' });

function veGiaoDien(goc, tt) {
  const gd = giaoDien();
  const nen = oChon([['game', 'Theo game'], ['toi', 'Đen (tối)'], ['sang', 'Trắng (sáng)']], gd.nen);
  const ngu = oChon([['vi', 'Tiếng Việt'], ['en', 'English']], gd.ngu);
  const anh = tao('select');
  const ro = tao('input', { type: 'range', min: '5', max: '70', value: String(gd.ro) });
  const tuChon = tao('input', { type: 'color', value: gd.nhan });
  const tep = tao('input', { type: 'file', accept: 'image/*' });
  const xem = tao('img', { className: 'ctv-xem', alt: '' });
  const oMau = MAU_NHAN.map(([ma, ten]) => {
    const b = tao('button', { type: 'button', className: 'ctv-mau', title: ten, onclick: () => doi({ nhan: ma }) });
    b.style.background = ma;
    b.setAttribute('aria-label', ten);
    b.dataset.ma = ma;
    return b;
  });
  const danhDau = () => {
    const g = giaoDien();
    for (const b of oMau) b.classList.toggle('ctv-dang', b.dataset.ma === g.nhan);
    const url = anhNen();
    xem.hidden = !url;
    if (url && xem.getAttribute('src') !== url) xem.src = url;
  };
  function doi(moi) {
    nho.ghi('giao_dien', { ...giaoDien(), ...moi });
    apGiaoDien(goc);
    danhDau();
    // Báo cho bộ dịch chạy lại
    goc.dispatchEvent(new CustomEvent('ctv-ngu', { bubbles: true }));
  }
  nen.onchange = () => doi({ nen: nen.value });
  ngu.onchange = () => doi({ ngu: ngu.value });
  anh.onchange = () => doi({ anh: anh.value });
  ro.oninput = () => doi({ ro: Number(ro.value) });
  tuChon.onchange = () => doi({ nhan: tuChon.value });
  // Ảnh từ máy được thu nhỏ trước khi cất
  tep.onchange = () => {
    const f = tep.files?.[0];
    if (!f) return;
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = tao('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      nho.ghi('anh_may', c.toDataURL('image/jpeg', 0.82));
      if (!nho.doc('anh_may', '')) return bao(tt, 'Không lưu được ảnh này.');
      anh.value = 'may';
      doi({ anh: 'may' });
    };
    img.onerror = () => bao(tt, 'Không đọc được ảnh này.');
    img.src = url;
  };
  const khung = tao('div', { className: 'ctv-page' },
    tao('div', { className: 'ctv-the ctv-o2' }, nhanCho('Nền', nen), nhanCho('Ngôn ngữ', ngu)),
    tao('div', { className: 'ctv-the' }, tao('h5', { textContent: 'Màu nhấn' }), tao('div', { className: 'ctv-dai-mau' }, ...oMau), nhanCho('Màu tự chọn', tuChon)),
    tao('div', { className: 'ctv-the' }, tao('h5', { textContent: 'Hình nền' }),
      tao('div', { className: 'ctv-o2' }, nhanCho('Lấy ảnh của', anh), nhanCho('Độ rõ', ro)),
      nhanCho('Hoặc chọn ảnh từ máy', tep), xem),
  );
  let cu = '';
  const ve = () => {
    const run = tt.state().run;
    const ds = Object.entries(run?.npc ?? {}).filter(([, n]) => !n.chuaGap).sort((a, b) => a[1].ten.localeCompare(b[1].ten, 'vi'));
    const moi = ds.map(([id, n]) => `${id}:${n.ten}`).join() + !!run;
    if (moi === cu) return;
    cu = moi;
    anh.replaceChildren(...[['', 'Không dùng'], ['me', 'Bản thân'], ['may', 'Ảnh từ máy'], ...ds.map(([id, n]) => [`npc:${id}`, n.ten])].map(([v, t]) => new Option(t, v)));
    anh.value = giaoDien().anh;
    apGiaoDien(goc);
    danhDau();
  };
  ve();
  return { khung, ve };
}

function veNhanVat(tt) {
  const khung = tao('div', { className: 'ctv-the' });
  let cu = '';
  const ve = () => {
    const run = tt.state().run;
    if (!run) return void (khung.textContent = 'Chưa vào kiếp nào.');
    const v = run.nhanVat;
    const R = tt.core['kernel/realms'];
    const can = R.tuViCan(v.canhGioi, v.tieuCanhGioi);
    const dong = [
      ['Tuổi', Math.floor(v.tuoi)],
      ['Khí huyết', khiHuyet(tt)],
      ['Linh thạch', v.linhThach ?? 0],
      ['Ngự linh', v.familiars?.length ?? 0],
      ...Object.entries(v.chiSo ?? {}).map(([k, n]) => [tt.core['kernel/state']?.TEN_CHI_SO?.[k] ?? TEN_CS[k] ?? k, Math.round(n)]),
    ];
    const moi = JSON.stringify([v.ten, v.canhGioi, v.tieuCanhGioi, Math.floor(v.tuVi), dong]);
    if (moi === cu) return;
    cu = moi;
    const vach = tao('i');
    vach.style.width = `${Math.min(100, (v.tuVi / can) * 100)}%`;
    khung.replaceChildren(
      tao('h4', { textContent: v.ten ?? 'Bản thân' }),
      tao('div', { textContent: trangThai(tt, v) }),
      tao('div', { className: 'ctv-thanh' }, vach),
      tao('div', { className: 'ctv-o2' }, ...dong.map(([a, b]) => tao('div', {}, tao('small', { textContent: a }), tao('br'), tao('b', { textContent: String(b) })))),
    );
  };
  return { khung, ve };
}
const TEN_CS = { than_thuc: 'Thần thức', ngo_tinh: 'Ngộ tính', khi_van: 'Khí vận', than_phap: 'Thân pháp', can_cot: 'Căn cốt', dao_tam: 'Đạo tâm', tam_ma: 'Tâm ma' };

// ——— Ngự linh ———
const LOAI_CON = [['linh_thu', 'Linh thú'], ['thu', 'Ngự thú'], ['trung', 'Luyện trùng'], ['khoi_loi', 'Luyện khôi'], ['thi', 'Luyện thi'], ['hon', 'Luyện hồn']];
const HE_CON = [['kim', 'Kim'], ['moc', 'Mộc'], ['thuy', 'Thủy'], ['hoa', 'Hỏa'], ['tho', 'Thổ'], ['loi', 'Lôi'], ['bang', 'Băng'], ['phong', 'Phong'], ['am', 'Âm'], ['vo_sac', 'Vô sắc']];
const TU_CHAT = [[1, '1 · Phàm'], [2, '2'], [3, '3'], [4, '4 · Chân huyết'], [5, '5 · Thần huyết'], [6, '6 · Thánh huyết']];
const TANG = [[0, 'Sơ kỳ'], [1, 'Trung kỳ'], [2, 'Hậu kỳ'], [3, 'Đỉnh phong']];
const HE_SO = [['khiHuyet', 'Khí huyết (%)'], ['phapLuc', 'Pháp lực (%)'], ['linhLuc', 'Linh lực (%)'], ['thanPhap', 'Thân pháp (%)'], ['nguLuc', 'Ngự lực tốn (%)']];
const pct = (f, k) => (f?.ctv?.[k] ?? 100) / 100;

const dsCanh = (tt) => {
  const R = tt.core['kernel/realms'];
  const max = R.CANH_GIOI_MAX ?? R.TOP_REALM ?? 9;
  return Array.from({ length: max + 1 }, (_, i) => [i, R.tenCanhGioi(i, 0).replace(/\s*(sơ kỳ|tầng 1)$/i, '')]);
};
const khuonCua = (tt, loai) =>
  [...tt.game.readCtx().content.enemies.values()]
    .filter((d) => d.ngu_linh?.loai?.includes(loai) || (loai === 'linh_thu' && d.tags?.includes('linh_thu')))
    .sort((a, b) => (a.canhGioi ?? 0) - (b.canhGioi ?? 0) || String(a.ten).localeCompare(String(b.ten), 'vi'));

function soTrong(tt, v, min, max, ten) {
  const n = Number(v);
  if (v === '' || !Number.isFinite(n) || n < min || n > max) loi(tt, `${ten}: hãy nhập từ ${min} đến ${max}.`);
  return n;
}
function timCon(tt, ctx, id) {
  const f = ctx.run.nhanVat.familiars?.find((x) => x.id === id);
  if (!f) loi(tt, 'Không tìm thấy con ngự linh này.');
  return f;
}

function dangKyNguLinh(tt, mod) {
  mod.addAction('nl_sua', (ctx, a) => {
    const f = timCon(tt, ctx, a.id);
    const canh = soTrong(tt, a.canh, 0, 9, 'Cảnh giới');
    const tang = soTrong(tt, a.tang, 0, 3, 'Tầng');
    const tuVi = soTrong(tt, a.tuVi, 0, MAX_NHAP, 'Tu vi');
    const heSo = Object.fromEntries(HE_SO.map(([k, ten]) => [k, soTrong(tt, a[k], k === 'nguLuc' ? 0 : 1, 100000, ten)]));
    if (a.loai !== f.kind) {
      // Gỡ khỏi ô đeo trước khi đổi loại
      tt.core['familiar/slots'].unequipFamiliar(ctx, f);
      f.kind = a.loai;
      if (f.kind === 'linh_thu') f.bond ??= 0;
    }
    Object.assign(f, { realm: canh, stage: tang, exp: tuVi, element: a.he, aptitude: soTrong(tt, a.tuChat, 1, 6, 'Tư chất') });
    f.name = String(a.ten ?? '').trim().slice(0, 40) || undefined;
    if (f.kind === 'linh_thu') f.bond = soTrong(tt, a.than, 0, 100, 'Thân thiết');
    f.ctv = heSo;
    ketQua = 'ok';
  });
  mod.addAction('nl_lanh', (ctx, a) => {
    const f = timCon(tt, ctx, a.id);
    delete f.injury;
    if (f.kind === 'trung') f.swarm = 100;
    ketQua = 'ok';
  });
  mod.addAction('nl_nap', (ctx, a) => {
    const f = timCon(tt, ctx, a.id);
    f.exp += soTrong(tt, a.so, 1, MAX_NHAP, 'Số tu vi nạp');
  });
  const taoCon = (ctx, a) => {
    const so = Math.floor(soTrong(tt, a.so, 1, 20, 'Số con'));
    for (let i = 0; i < so; i++) {
      const f = tt.core['familiar/familiar'].createFamiliar(ctx, { template: a.khuon, kind: a.loai, aptitude: Number(a.tuChat) });
      Object.assign(f, { realm: Number(a.canh), stage: Number(a.tang), exp: 0 });
    }
  };
  mod.addAction('nl_ap', (ctx, a) => {
    taoCon(ctx, a);
    ketQua = 'ok';
  });
  // Lò ấp: gửi vào, đủ giờ thì nhận
  mod.addAction('nl_gui', (ctx, a, h) => {
    const so = Math.floor(soTrong(tt, a.so, 1, 20, 'Số con'));
    const data = { ...(h.data() ?? {}) };
    const lo = [...(data.lo ?? [])];
    if (lo.length >= 10) loi(tt, 'Lò ấp đã đầy (10 lượt). Hãy nhận hoặc hủy bớt.');
    const cho = thoiGianAp(tt, a.cach, a.canh);
    lo.push({ ma: `${Date.now()}-${lo.length}`, cach: a.cach, a: { loai: a.loai, khuon: a.khuon, canh: a.canh, tang: a.tang, tuChat: a.tuChat, so }, ten: a.ten, tong: cho, xong: (a.cach === 'nam' ? ctx.run.nam : Date.now()) + cho });
    data.lo = lo;
    h.setData(data);
    ketQua = 'ok';
  });
  mod.addAction('nl_lo', (ctx, a, h) => {
    const data = { ...(h.data() ?? {}) };
    const o = (data.lo ?? []).find((x) => x.ma === a.ma);
    if (!o) return;
    if (a.nhan) {
      if (conLai(o, ctx.run.nam) > 0) loi(tt, 'Trứng chưa nở.');
      taoCon(ctx, o.a);
    }
    data.lo = data.lo.filter((x) => x !== o);
    h.setData(data);
    ketQua = 'ok';
  });
  mod.addAction('nl_chep', (ctx, a) => {
    const f = timCon(tt, ctx, a.id);
    const ban = JSON.parse(JSON.stringify(f));
    for (const k of ['id', 'buried', 'possess', 'from', 'king', 'installed', 'parts']) delete ban[k];
    const moi = tt.core['familiar/familiar'].createFamiliar(ctx, { template: f.template, kind: f.kind });
    Object.assign(moi, ban);
    ketQua = 'ok';
  });
  mod.addAction('nl_tha', (ctx, a) => {
    const lyDo = tt.core['familiar/familiar'].releaseFamiliar(ctx, timCon(tt, ctx, a.id));
    if (lyDo) loi(tt, lyDo);
  });
  mod.patch('core/familiar/familiar', 'familiarPower', (goc) => (f, ...a) => {
    const r = goc(f, ...a);
    return f?.ctv ? { ...r, hp: r.hp * pct(f, 'khiHuyet'), mana: r.mana * pct(f, 'phapLuc') } : r;
  });
  mod.patch('core/familiar/budget', 'familiarCost', (goc) => (f, ...a) => goc(f, ...a) * pct(f, 'nguLuc'));
  mod.patch('core/combat/familiar', 'buildOwnerFamiliarUnit', (goc) => (content, owner, f, ...a) => {
    const u = goc(content, owner, f, ...a);
    if (u && f?.ctv) {
      if (typeof u.toc === 'number') u.toc *= pct(f, 'thanPhap');
      for (const k of ['linhLuc', 'linhLucToiDa', 'linhLucMoiLuot']) if (typeof u[k] === 'number') u[k] = Math.round(u[k] * pct(f, 'linhLuc'));
    }
    return u;
  });
}

// Thời gian ấp: theo năm trong game (đúng số năm nghi thức của game) hoặc theo phút ngoài đời (quy ước của mod)
function thoiGianAp(tt, cach, canh) {
  if (cach === 'nam') return tt.core.index?.HATCH_YEARS ?? 1;
  return (Number(canh) + 1) * 5 * 60000;
}
const conLai = (o, nam) => Math.max(0, o.xong - (o.cach === 'nam' ? nam : Date.now()));
function chuThoiGian(cach, v) {
  if (cach === 'nam') return `${Math.round(v * 10) / 10} năm trong game`;
  const giay = Math.ceil(v / 1000);
  const g = Math.floor(giay / 3600);
  const p = Math.floor((giay % 3600) / 60);
  return [g && `${g} giờ`, p && `${p} phút`, (!g && giay % 60) ? `${giay % 60} giây` : ''].filter(Boolean).join(' ') || '0 giây';
}

function veNguLinh(tt) {
  const khung = tao('div', { className: 'ctv-page' });
  let dangChon = '';
  let loc = '';
  let man = 'ds';
  let cu = null;
  const lam = (ten, args, xong) => {
    ketQua = '';
    try {
      tt.game.modAction(ID, ten, args);
    } catch {
      return bao(tt, 'Mod chưa nạp đủ. Hãy tải lại trang.');
    }
    if (ketQua && xong) bao(tt, xong);
    cu = null;
    ve();
  };
  const chip = (chu, bat, onclick) => {
    const b = tao('button', { type: 'button', textContent: chu, onclick });
    b.setAttribute('aria-pressed', String(bat));
    return b;
  };

  // Màn ấp: dựng một lần
  const loaiAp = oChon(LOAI_CON);
  const khuon = tao('select');
  const canhAp = tao('select');
  const tangAp = oChon(TANG);
  const tcAp = oChon(TU_CHAT, 3);
  const soAp = oNhap(1);
  const cachAp = oChon([['phut', 'Chờ theo giờ ngoài đời'], ['nam', 'Chờ theo năm trong game']]);
  const baoGio = tao('div', { className: 'ctv-giai' });
  const lo = tao('div', { className: 'ctv-page' });
  const veBao = () => {
    baoGio.textContent = `⏳ Ấp thường sẽ mất ${chuThoiGian(cachAp.value, thoiGianAp(tt, cachAp.value, canhAp.value || 0))}. Ấp ngay thì không phải chờ.`;
  };
  cachAp.onchange = canhAp.onchange = veBao;
  let dauLo = '';
  const veLo = () => {
    const run = tt.state().run;
    const ds = run?.modData?.[ID]?.lo ?? [];
    const dong = ds.map((o) => ({ o, con: conLai(o, run.nam) }));
    const moi = JSON.stringify(dong.map((d) => [d.o.ma, chuThoiGian(d.o.cach, d.con)]));
    if (moi === dauLo) return;
    dauLo = moi;
    lo.replaceChildren(tao('b', { textContent: `🥚 Lò ấp (${ds.length}/10)` }), ...dong.map(({ o, con }) => {
      const xong = con <= 0;
      const thanh = tao('progress', { max: 1, value: o.tong ? 1 - con / o.tong : 1 });
      thanh.style.width = '100%';
      const nhan = nutBam('Nhận', () => lam('nl_lo', { ma: o.ma, nhan: true }, 'Đã nở. Xem trong danh sách.'), true);
      nhan.disabled = !xong;
      const huy = nutBam('Hủy', () => lam('nl_lo', { ma: o.ma }));
      const moc = o.cach === 'nam' ? `nở vào năm ${Math.ceil(o.xong)}` : `nở lúc ${new Date(o.xong).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })}`;
      return tao('div', { className: 'ctv-the' },
        tao('b', { textContent: `${o.ten} × ${o.a.so}` }),
        tao('div', { textContent: xong ? '✅ Đã nở, bấm Nhận' : `Còn ${chuThoiGian(o.cach, con)} · ${moc}` }),
        tao('small', { textContent: `Tổng thời gian ấp: ${chuThoiGian(o.cach, o.tong)}` }),
        thanh,
        tao('div', { className: 'ctv-hang-nut' }, nhan, huy),
      );
    }));
    if (!ds.length) lo.append(tao('small', { textContent: 'Lò đang trống.' }));
  };
  const henLo = setInterval(() => {
    if (!khung.isConnected) return clearInterval(henLo);
    if (man === 'ap') veLo();
  }, 1000);
  const napKhuon = () => {
    const R = tt.core['kernel/realms'];
    khuon.replaceChildren(...khuonCua(tt, loaiAp.value).map((d) => new Option(`${d.ten} (${R.tenCanhGioi(d.canhGioi ?? 0, 0)})`, d.id)));
  };
  loaiAp.onchange = napKhuon;
  const manAp = tao('div', { className: 'ctv-the' },
    tao('div', { className: 'ctv-o2' }, nhanCho('Loại', loaiAp), nhanCho('Giống', khuon), nhanCho('Cảnh giới', canhAp), nhanCho('Tầng', tangAp), nhanCho('Tư chất / huyết mạch', tcAp), nhanCho('Số con', soAp), nhanCho('Cách ấp thường', cachAp)),
    baoGio,
    tao('div', { className: 'ctv-hang-nut' }, nutBam('Ấp ngay', () => {
      if (!khuon.value) return bao(tt, 'Không có giống nào cho loại này.');
      lam('nl_ap', { loai: loaiAp.value, khuon: khuon.value, canh: canhAp.value, tang: tangAp.value, tuChat: tcAp.value, so: soAp.value }, 'Đã xong. Xem trong danh sách.');
    }, true), nutBam('Ấp thường (chờ)', () => {
      if (!khuon.value) return bao(tt, 'Không có giống nào cho loại này.');
      lam('nl_gui', { loai: loaiAp.value, khuon: khuon.value, ten: khuon.options[khuon.selectedIndex].text, canh: canhAp.value, tang: tangAp.value, tuChat: tcAp.value, so: soAp.value, cach: cachAp.value }, 'Đã đưa vào lò ấp.');
    })),
    lo,
  );
  const seg = tao('div', { className: 'ctv-seg ctv-loc' });
  const thanLoc = tao('div', { className: 'ctv-loc' });
  const ds = tao('div', { className: 'ctv-ds' });
  const sua = tao('div');
  const manDs = tao('div', { className: 'ctv-page' }, thanLoc, ds, sua);
  khung.append(seg, manDs, manAp);

  const ve = () => {
    const run = tt.state().run;
    const con = run?.nhanVat.familiars ?? [];
    const moi = JSON.stringify([!!run, man, loc, dangChon, con, run?.modData?.[ID]?.lo]);
    // Không dựng lại khi dữ liệu không đổi, để khỏi mất chữ đang gõ
    if (moi === cu) return;
    cu = moi;
    const doiMan = (m) => () => { man = m; cu = null; ve(); };
    seg.replaceChildren(chip('Danh sách', man === 'ds', doiMan('ds')), chip('Ấp mới', man === 'ap', doiMan('ap')));
    manDs.hidden = man !== 'ds';
    manAp.hidden = man !== 'ap';
    if (!run) return void (ds.textContent = 'Chưa vào kiếp nào.');
    if (man === 'ap' && !canhAp.options.length) {
      canhAp.replaceChildren(...dsCanh(tt).map(([v, t]) => new Option(t, v)));
      canhAp.value = String(run.nhanVat.canhGioi);
      napKhuon();
    }
    if (man === 'ap') {
      veBao();
      dauLo = '';
      veLo();
    }
    const F = tt.core['familiar/familiar'];
    const R = tt.core['kernel/realms'];
    const content = tt.game.readCtx().content;
    thanLoc.replaceChildren(...[['', 'Tất cả'], ...LOAI_CON].map(([k, t]) => chip(t, loc === k, () => { loc = k; cu = null; ve(); })));
    const hien = con.filter((f) => !loc || f.kind === loc);
    ds.replaceChildren(...hien.map((f) => chip('', f.id === dangChon, () => { dangChon = f.id; cu = null; ve(); })));
    hien.forEach((f, i) => ds.children[i].append(
      tao('b', { textContent: F.familiarName(content, f) }),
      tao('small', { textContent: `${LOAI_CON.find((l) => l[0] === f.kind)?.[1] ?? f.kind} · ${R.tenCanhGioi(f.realm, f.stage)} · ${HE_CON.find((h) => h[0] === f.element)?.[1] ?? ''}` }),
    ));
    if (!hien.length) ds.textContent = 'Chưa có con ngự linh nào.';
    const f = hien.find((x) => x.id === dangChon);
    if (!f) return sua.replaceChildren(tao('small', { textContent: hien.length ? 'Chưa chọn con nào.' : '' }));
    const o = {
      ten: oNhap(f.name ?? '', 'text'),
      loai: oChon(LOAI_CON, f.kind),
      he: oChon(HE_CON, f.element),
      canh: oChon(dsCanh(tt), f.realm),
      tang: oChon(TANG, f.stage),
      tuChat: oChon(TU_CHAT, f.aptitude),
      tuVi: oNhap(Math.floor(f.exp)),
      than: oNhap(f.bond ?? 0),
      ...Object.fromEntries(HE_SO.map(([k]) => [k, oNhap(f.ctv?.[k] ?? 100)])),
    };
    const nhom = (ten, ds2) => [tao('h5', { textContent: ten }), tao('div', { className: 'ctv-o2' }, ...ds2.map(([k, t]) => nhanCho(t, o[k])))];
    const luu = () => lam('nl_sua', { id: f.id, ...Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x.value])) }, 'Đã gửi thay đổi.');
    const nap = oNhap(1000);
    sua.replaceChildren(tao('div', { className: 'ctv-the' },
      tao('h4', { textContent: F.familiarName(content, f) }),
      ...nhom('Thông tin', [['ten', 'Tên'], ['loai', 'Loại'], ['he', 'Hệ'], ['than', 'Thân thiết']]),
      ...nhom('Cảnh giới và tư chất', [['canh', 'Cảnh giới'], ['tang', 'Tầng'], ['tuChat', 'Tư chất / huyết mạch'], ['tuVi', 'Tu vi']]),
      ...nhom('Sức mạnh (%)', HE_SO),
      tao('div', { className: 'ctv-hang-nut' },
        nutBam('Lưu thay đổi', luu, true),
        nutBam('Tối đa', () => {
          o.tang.value = '3';
          o.tuChat.value = '6';
          o.than.value = '100';
          for (const [k] of HE_SO) o[k].value = k === 'nguLuc' ? 0 : 1000;
          luu();
        })),
      tao('h5', { textContent: 'Nạp liệu' }),
      tao('div', { className: 'ctv-o2' }, nhanCho('Nạp tu vi', nap), nutBam('Nạp liệu', () => lam('nl_nap', { id: f.id, so: nap.value }, 'Đã gửi thay đổi.'))),
      tao('div', { className: 'ctv-hang-nut' },
        nutBam('Chữa lành', () => lam('nl_lanh', { id: f.id }, 'Đã chữa lành.')),
        nutBam('Phục chế (sao chép)', () => lam('nl_chep', { id: f.id }, 'Đã sao chép.')),
        nutBam('Thả', (e) => {
          if (e.target.dataset.hoi) return lam('nl_tha', { id: f.id });
          e.target.dataset.hoi = '1';
          e.target.textContent = 'Bấm lần nữa để thả';
        })),
    ));
  };
  return { khung, ve };
}

// ——— Tiếng Anh ———
const EN = {"Thêm ▾":"More ▾","Hạ phẩm":"Low grade","Trung phẩm":"Middle grade","Thượng phẩm":"High grade","Hoàn Mỹ":"Perfect","Sát thương gây ra (%)":"Damage dealt (%)","Pháp lực / lực thể tu (%)":"Spell / body power (%)","Uy lực chiêu công pháp (%)":"Technique skill power (%)","Linh lực hồi mỗi lượt (%)":"Spirit energy regen per turn (%)","Linh lực tối đa trong trận (%)":"Max spirit energy in battle (%)","Linh lực tốn khi dùng chiêu (%)":"Skill spirit energy cost (%)","Tốc độ tu luyện (%)":"Cultivation speed (%)","Luyện Hư":"Void Refinement","Hợp Thể":"Body Integration","Đại Thừa":"Great Ascension","Độ Kiếp":"Tribulation","Phá không":"Void walking","Đường trên Hóa Thần chưa mở (mở trong Mod → Hệ thống nghịch thiên)":"Realms above Spirit Transformation are locked (unlock in Mod → Defy Heaven System)","Không có vật phẩm này.":"No such item.","Số lượng từ 1 đến 999.":"Amount must be 1 to 999.","Đã nhận {} × {}.":"Received {} × {}.","Thiên Đạo nhường bạn {} linh thạch.":"Heaven grants you {} spirit stones.","Hệ thống nghịch thiên":"Defy Heaven System","Lên 1 tầng":"Up 1 stage","Mở đường trên Hóa Thần":"Unlock higher realms","Đột phá":"Breakthrough","Kết giao ngay":"Befriend now","Thu đệ tử ngay":"Take disciple now","Hãy mở đường trên Hóa Thần trước.":"Unlock the higher realms first.","Hãy nhập số từ 1 đến 1.000.000.000.":"Enter a number from 1 to 1,000,000,000.","Tỉ lệ phải từ 1% đến 100%.":"Chance must be 1% to 100%.","Bạn đã ở cảnh giới cao nhất.":"You are already at the highest realm.","Đột phá thất bại. Không mất gì, có thể thử lại.":"Breakthrough failed. Nothing lost, try again.","Đột phá thành công: {}{}":"Breakthrough succeeded: {}{}","Đột phá thất bại, thân tử đạo tiêu.":"Breakthrough failed. You have perished.","Đột phá thất bại (chịu hậu quả theo game).":"Breakthrough failed (game penalties apply).","Phải từ Trúc Cơ trở lên mới trùng kết được.":"Re-condensing requires Foundation Establishment or higher.","Trùng kết thất bại. Vẫn là {}, không mất gì.":"Re-condensing failed. Still {}, nothing lost.","Trùng kết thành công: {} → {}":"Re-condensing succeeded: {} → {}","Hãy nhập khí huyết từ 1 đến 1.000.000.000.000.":"Enter health from 1 to 1,000,000,000,000.","{}: hãy nhập từ 0 đến 1.000.000.":"{}: enter 0 to 1,000,000.","Không tìm thấy người này.":"Person not found.","Hãy nhập số hảo cảm.":"Enter an affinity value.","Người này đã ở cảnh giới cao nhất.":"This person is already at the highest realm.","Hai người đã là bằng hữu.":"You are already friends.","Hai người đã có quan hệ thân hơn bằng hữu.":"Your bond is already closer than friendship.","Game không cho đổi quan hệ với người này (người thân, luật sư môn…).":"The game does not allow changing this relationship (family, sect rules…).","Đã kết giao với {}.":"You befriended {}.","{} đã bái bạn làm sư phụ.":"{} is now your disciple.","Chưa vào kiếp nào.":"No active life.","Hãy chọn một người trước.":"Select a person first.","Cả hai phải đủ 18 tuổi.":"Both must be at least 18.","Đây là người thân của bạn.":"This person is your family.","Giới tính không hợp lệ.":"Invalid gender.","nữ":"female","{} nay là {}.":"{} is now {}.","Hai người đã là đạo lữ.":"You are already Dao companions.","{} chưa nhận lời. Có thể tỏ lại ngay.":"{} has not accepted. You can try again now.","{} đã nhận lời, hai người kết thành đạo lữ.":"{} accepted. You are now Dao companions.","{} đã có tình ý với bạn.":"{} now has feelings for you.","Chỉ cầu tự được với đạo lữ.":"You can only try for a child with a Dao companion.","Chưa có duyên. Có thể cầu tự lại ngay.":"Not this time. You can try again now.","Đứa trẻ đã chào đời.":"The child has been born.","Đã có tin vui, đứa trẻ sẽ sinh khi thời gian trôi.":"Good news: the child will be born as time passes.","Có tin vui với {}. Một năm nữa sinh.":"Good news with {}. Birth in one year.","Không còn dữ liệu của người này.":"No data left for this person.","Người này vẫn còn sống.":"This person is still alive.","{} đã sống lại, {} tuổi.":"{} is alive again, age {}.","Tìm người đã khuất theo tên, quan hệ…":"Search the departed by name or relation…","Xoá oán thù khi hồi sinh":"Clear grudges on revival","Đã hồi sinh {} người.":"Revived {} people.","Đã hồi sinh.":"Revived.","🕯 Cõi U Minh":"🕯 Netherworld","{} hồn đang chờ được gọi về":"{} souls waiting to be called back","Chưa có ai khuất núi. Mọi người vẫn bình an.":"Nobody has passed away. Everyone is safe.","Hồi sinh cả {} người":"Revive all {} people","· mất năm {}":"· died in year {}","Thu gọn ▲":"Collapse ▲","Xem thêm ▼":"Show more ▼","Hồi sinh":"Revive","Cảnh giới lúc mất: {}":"Realm at death: {}","Hưởng dương {} tuổi":"Died at age {}","Ra đi vì hết thọ nguyên":"Died of old age","Hảo cảm với bạn: {}":"Affinity toward you: {}","Khi trở về: người già được trẻ lại, người mất khi còn nhỏ giữ nguyên tuổi.":"On return the old become young again; those who died as children keep their age.","Không tìm thấy ai.":"No one found.","Bấm lần nữa để hồi sinh {} người":"Press again to revive {} people","Hãy nhập số từ 0 đến 10.000.":"Enter a number from 0 to 10,000.","đang bật":"on","đang tắt":"off","Tâm ma của bạn: {} · Khoá không cho tăng: {}":"Your inner demon: {} · Lock against increase: {}","Đặt bằng số này":"Set to this number","Tăng thêm":"Increase","Giảm bớt":"Decrease","Xoá sạch":"Clear all","Bật / tắt khoá":"Toggle lock","Tâm ma (bản thân)":"Inner demon (you)","Lương":"Liang","Bắc Minh":"Northern Abyss","Đại Ung":"Great Yong","Thịnh":"Sheng","Viêm":"Yan","còn nguyên":"intact","đã vỡ":"broken","trong tay bạn":"in your hands","Bản game này chưa có Năm khóa Thiên Môn. Hãy tải lại trang để cập nhật.":"This game version has no Five Heaven Gate Locks. Reload the page to update.","Kiếp này đã chốt kết, không đổi khóa được nữa.":"This life's ending is fixed; locks can no longer change.","Kiếp này đã chốt một kết rồi.":"This life already has a fixed ending.","Game không nhận kết này.":"The game rejected this ending.","Cả năm khóa":"All five locks","Khóa {}":"Lock {}","(bước qua cửa được)":"(you can pass the gate)","chưa định":"undecided","Khóa {}: {}":"Lock {}: {}","Kết đã chốt: {}":"Fixed ending: {}","Còn nguyên":"Intact","Phá vỡ":"Break","Giữ trong tay":"Hold","Chốt kết này (bấm 2 lần)":"Fix this ending (press twice)","Kết đã chốt thì không đổi được. Bấm lần nữa để xác nhận.":"A fixed ending cannot be changed. Press again to confirm.","Năm khóa Thiên Môn (của game)":"Five Heaven Gate Locks (from the game)","Đã mở đường: Luyện Hư → Hợp Thể → Đại Thừa → Độ Kiếp.":"Unlocked: Void Refinement → Body Integration → Great Ascension → Tribulation.","Đã đóng đường trên Hóa Thần.":"Higher realms locked.","Người này đã qua đời.":"This person has passed away.","Không đổi: {}":"Unchanged: {}","Ngẫu nhiên theo game":"Random (game rules)","Không mất gì":"Lose nothing","Chịu hậu quả theo game (có thể chết)":"Game penalties (may die)","Lên 1 bậc":"Up 1 grade","Giữ nguyên":"Keep","Khí huyết tối đa hiện tại: {}":"Current max health: {}","Tự đột phá":"Self breakthrough","Tỉ lệ thành công (1–100%)":"Success chance (1–100%)","Phẩm chất nếu thành (từ Trúc Cơ)":"Grade on success (Foundation and above)","Nếu thất bại":"On failure","Đột phá ngay":"Break through now","Trùng kết":"Re-condense","Phẩm chất nếu thành":"Grade on success","Khí huyết":"Health","Số khí huyết":"Health amount","Cộng thêm":"Add","Trả về gốc":"Reset","Chiêu không cần đợi lượt hồi":"Skills have no cooldown","Đã trả chỉ số về gốc.":"Stats reset.","Đã áp dụng chỉ số.":"Stats applied.","Chiến đấu và tu luyện (100 = giữ nguyên)":"Combat and cultivation (100 = unchanged)","Áp dụng":"Apply","Cháu, chắt":"Grandchildren","Đạo lữ, thiếp":"Companions, concubines","Đệ tử":"Disciples","Tất cả":"All","mở":"unlock","đóng":"locked","Đã {} đường trên Hóa Thần cho {} người.":"Higher realms: {} for {} people.","Đã làm cho {} người.":"Done for {} people.","Bỏ qua {} người (đã mất, đã tột đỉnh hoặc chưa mở đường trên Hóa Thần).":"Skipped {} people (dead, at peak, or higher realms locked).","Tìm tên hoặc quan hệ":"Search name or relation","· đã mở đường":"· unlocked","{} · {} · {} · hảo cảm {}{}":"{} · {} · {} · affinity {}{}","Đã chọn {} người":"{} selected","Không có ai trong nhóm này.":"No one in this group.","Chưa chọn ai.":"Nobody selected.","Làm cho nhiều người cùng lúc":"Apply to many people","Chọn hết":"Select all","Bỏ chọn":"Clear selection","Cộng tu vi":"Add cultivation","Lên đỉnh":"To peak","Đột phá đại cảnh giới":"Major breakthrough","Đóng đường trên Hóa Thần":"Lock higher realms","Cộng hảo cảm":"Add affinity","Đặt hảo cảm bằng":"Set affinity to","Anh chị em":"Siblings","Cháu":"Grandchild","Chắt":"Great-grandchild","Chưa có quan hệ":"No relation","Tìm tên hoặc quan hệ: con, cháu, đạo lữ…":"Search name or relation: child, companion…","Đang chọn: {} · Đổi người ▾":"Selected: {} · Change ▾","Chọn người ▾":"Choose person ▾","mất năm {}":"died in year {}","{} người":"{} people","Không tìm thấy ai. Thử tên khác hoặc bấm Tất cả.":"No one found. Try another name or press All.","Đạo lữ":"Dao companion","Người này không còn sống.":"This person is no longer alive.","Đã thêm {} năm thọ nguyên.":"Added {} years of lifespan.","Linh căn đã đổi: {}.":"Spirit root changed: {}.","Số năm thọ thêm":"Extra lifespan years","Tăng tuổi thọ":"Extend lifespan","Phẩm linh căn":"Spirit root grade","Đổi linh căn":"Change spirit root","Cải mệnh một lần: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh.":"Change fate: inner demon 0, +1,000 years, cultivation to peak.","Nhận linh thạch: nhập số rồi bấm.":"Get spirit stones: enter a number, then press.","Tăng tuổi thọ: cộng số năm và gỡ phần thọ đã bị tổn.":"Extend lifespan: adds years and restores lost lifespan.","Đổi linh căn: chọn phẩm, game rút lại hệ và ưu tiên hệ cũ.":"Change spirit root: pick a grade; elements are rerolled, favoring old ones.","Cộng số: thêm đúng lượng tu vi đã nhập.":"Add amount: adds exactly the cultivation entered.","Lên 1 tầng hoặc lên đỉnh: tăng trong cảnh giới hiện tại.":"Up 1 stage or to peak: within the current realm.","Từ Hóa Thần trở lên cần mở đường trước.":"Above Spirit Transformation, unlock first.","Cộng thêm hoặc đặt mức tình cảm của người đang chọn với bạn.":"Add or set the selected person's affinity toward you.","Tỏ lòng: chọn tỉ lệ, có thể kết đạo lữ luôn.":"Confess: choose a chance; may become companions at once.","Cầu tự: chỉ với đạo lữ, có thể sinh ngay.":"Child: companions only, can be born at once.","Yêu cầu cả hai đủ 18 tuổi.":"Both must be 18 or older.","Chọn nhóm, tick người cần làm rồi bấm việc muốn thực hiện.":"Pick a group, tick people, then press an action.","Đổi nhóm sẽ bỏ chọn cũ để tránh làm nhầm.":"Changing group clears the selection to avoid mistakes.","Đặt trạng thái từng khóa hoặc cả năm khóa.":"Set each lock, or all five.","Kết đã chốt thì không đổi lại được, nên xuất bản lưu trước.":"A fixed ending is permanent, so export your save first.","ⓘ Xem tác dụng và cách dùng":"ⓘ Effects and how to use","Chúc mừng năm mới!":"Happy New Year!","Đạo hữu năm nay đột phá thuận lợi. Nhớ nghỉ mắt giữa các lần bế quan.":"Smooth breakthroughs this year. Rest your eyes between seclusions.","Lễ Tình nhân":"Valentine's Day","Đừng quên hỏi thăm đạo lữ, và người thương ngoài đời.":"Check on your companion, and your loved one in real life.","Quốc tế Phụ nữ":"International Women's Day","Gửi một lời chúc đến những người phụ nữ quanh bạn nhé.":"Send a kind word to the women around you.","Ngày Thống nhất 30/4":"Reunification Day, April 30","Nghỉ lễ vui vẻ, đi đường cẩn thận.":"Enjoy the holiday and travel safely.","Quốc khánh 2/9":"National Day, September 2","Chúc đạo hữu ngày lễ vui.":"Happy holiday, fellow cultivator.","Phụ nữ Việt Nam":"Vietnamese Women's Day","Một lời chúc nhỏ cũng đủ làm ai đó vui.":"A small wish can make someone's day.","Đêm Halloween":"Halloween Night","Âm khí đang thịnh, coi chừng tâm ma. Đừng thức quá khuya.":"Yin energy is strong; beware your inner demon. Don't stay up late.","Đêm Giáng sinh":"Christmas Eve","Chúc đạo hữu một đêm ấm áp.":"Have a warm evening.","Giáng sinh vui vẻ!":"Merry Christmas!","Dành chút thời gian cho người thân nhé.":"Spend some time with family.","Đêm Giao thừa dương lịch":"New Year's Eve","Sắp sang năm mới. Nhớ xuất bản lưu để giữ lại hành trình năm nay.":"The new year is near. Export your save to keep this year's journey.","Chúc mừng Tết Nguyên Đán!":"Happy Lunar New Year!","Vạn sự như ý, đạo hữu nhớ dành thời gian cho gia đình.":"Best wishes; remember to make time for family.","Tết Trung Thu":"Mid-Autumn Festival","Trăng tròn, nhớ ăn miếng bánh cùng người nhà.":"The moon is full; share a mooncake with family.","Mở Hệ thống nghịch thiên":"Open Defy Heaven System","Thu nhỏ":"Zoom out","Về cỡ 100%":"Reset to 100%","Phóng to":"Zoom in","Đóng":"Close","☯ Nghịch thiên":"☯ Defy Heaven","Nghịch thiên cải mệnh":"Defy fate","Cải mệnh: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh cảnh giới.":"Change fate: inner demon 0, +1,000 years, cultivation to realm peak.","Số linh thạch nhận thêm":"Spirit stones to receive","Nhận linh thạch":"Get spirit stones","Chưa xếp bậc":"Unranked","Phàm":"Mortal","Hoàng":"Yellow","Huyền":"Mystic","Địa":"Earth","Thiên":"Heaven","Tiên":"Immortal","Thần":"Divine","Nghịch Thiên":"Heaven-Defying","Đan dược":"Pills","Linh dược":"Spirit herbs","Nguyên liệu":"Materials","Yêu tài":"Beast parts","Công pháp":"Techniques","Pháp khí":"Artifacts","Phù lục":"Talismans","Đơn phương":"Recipes","Trữ vật":"Storage","Dụng cụ":"Tools","Phương tiện":"Vehicles","Dị hỏa":"Strange flames","Đặc sản":"Specialties","Lệnh bài":"Tokens","Trận văn":"Array patterns","Trứng thú":"Beast eggs","Trận bàn":"Array plates","Linh kiện khôi lỗi":"Puppet parts","Khác":"Other","Đan dược: mở Túi đồ, chọn viên đan rồi dùng. Đan uống nhiều dễ bị kháng thuốc, tác dụng giảm dần.":"Pills: open the Bag, pick one and use it. Heavy use builds resistance.","Linh dược: giữ để luyện đan hoặc dùng cho việc cần dược liệu.":"Spirit herbs: keep for alchemy or tasks needing herbs.","Nguyên liệu: dùng khi luyện chế. Có đủ nguyên liệu và phương thì mới luyện được.":"Materials: used in crafting, along with the right recipe.","Yêu tài: nguyên liệu lấy từ yêu thú, dùng để luyện chế hoặc bán.":"Beast parts: from beasts; craft with them or sell.","Công pháp: mở Túi đồ để học hoặc trang bị. Trang bị xong mới có linh lực và chiêu.":"Techniques: learn or equip from the Bag to gain energy and skills.","Pháp khí: mở Túi đồ và trang bị. Chiêu của pháp khí dùng trong giao chiến.":"Artifacts: equip from the Bag; their skills are used in battle.","Phù lục: mang theo trong túi, dùng khi giao chiến.":"Talismans: carry them and use in battle.","Đơn phương: dùng một lần để học công thức, sau đó luyện chế được món tương ứng.":"Recipes: use once to learn, then craft the item.","Trữ vật: mang theo là tăng số ô túi. Chỉ món tốt nhất có tác dụng, không cộng dồn.":"Storage: adds bag slots. Only the best one counts.","Dụng cụ luyện chế: giữ trong túi để làm nghề tương ứng.":"Crafting tools: keep in the bag to practice the craft.","Phương tiện: có trong người thì đi lại nhanh hơn.":"Vehicles: travel faster while carried.","Dị hỏa: hỗ trợ luyện đan, luyện bảo. Chỉ món tốt nhất được tính.":"Strange flames: help alchemy and forging. Only the best counts.","Trứng thú: đem ấp để có linh thú.":"Beast eggs: hatch them for spirit beasts.","Trận bàn: dùng để bày trận.":"Array plates: used to set formations.","Trận văn: lắp vào khôi lỗi.":"Array patterns: install into puppets.","Linh kiện khôi lỗi: lắp khi chế hoặc nâng cấp khôi lỗi.":"Puppet parts: fit them when building or upgrading puppets.","Mô tả":"Description","Tác dụng khi dùng":"Effect on use","Khi giao chiến":"In battle","Khi bế quan":"In seclusion","Khi đột phá":"On breakthrough","Chiêu đi kèm":"Included skills","Chỉ số":"Stats","Linh lực gốc mỗi lượt: {}":"Base spirit energy per turn: {}","Thêm {} ô túi":"+{} bag slots","Tốc độ đi lại: {}":"Travel speed: {}","Bay được":"Can fly","Vượt biển được":"Can cross seas","Cộng {} điểm luyện đan, luyện bảo":"+{} alchemy and forging","Cách dùng":"How to use","Giữ trong túi. Game không ghi cách dùng riêng cho loại này.":"Keep in the bag. The game gives no specific use.","Dùng được ngay giữa trận đấu.":"Usable during battle.","Chọn viên này khi bế quan tu luyện.":"Select it when entering seclusion.","Chọn khi bế quan để luyện hóa, mỗi năm một viên.":"Select in seclusion to refine, one per year.","Chọn khi xung kích đại cảnh giới.":"Select when attempting a major breakthrough.","Có tác dụng ngay khi còn nằm trong túi.":"Works while in the bag.","Yêu cầu và thông tin":"Requirements and info","Hợp cảnh giới: {}":"Suited realm: {}","Giá gốc: {} linh thạch":"Base price: {} spirit stones","Công dụng khác, nơi cần đến":"Other uses","Tìm tên vật phẩm…":"Search item name…","Mọi loại":"All types","‹ Trước":"‹ Previous","Bậc {}":"Rank {}","▲ Ẩn giải thích":"▲ Hide explanation","▼ Bấm để xem tác dụng và cách dùng":"▼ Show effects and how to use","Lấy":"Take","Không tìm thấy. Thử từ ngắn hơn hoặc bấm Tất cả.":"Not found. Try a shorter word or press All.","Trang {}/{} · {} món":"Page {}/{} · {} items","Cộng số trên":"Add amount","Hảo cảm (-100 đến 100)":"Affinity (-100 to 100)","Cộng":"Add","Trừ":"Subtract","Đặt bằng":"Set to","Thành công thì kết đạo lữ luôn":"Become companions on success","Sinh ngay, không chờ một năm":"Born at once, no one-year wait","Nữ":"Female","Bỏ qua thù ghét (tộc, tông, môn quy)":"Ignore hostility (clan, sect, rules)","Đổi giới tính":"Change gender","Quan hệ (làm ngay)":"Relationship (instant)","Tỏ lòng":"Confess","Tỉ lệ thành công (%)":"Success chance (%)","Tỏ lòng ngay":"Confess now","Cầu tự (với đạo lữ)":"Child (with companion)","Tỉ lệ có con (%)":"Conception chance (%)","Cầu tự ngay":"Try for a child now","Dùng % này cho nút Cầu tự của game":"Use this % for the game's child button","Trả nút của game về gốc":"Reset the game's button","Nhân vật":"Character","Ngự linh":"Spirit beasts","Giao diện":"Appearance","Bản thân":"Myself","Thiên Đạo ban thưởng":"Heaven's rewards","Thọ nguyên và linh căn":"Lifespan and spirit root","Từng người":"People","Tu vi và cảnh giới":"Cultivation and realm","Hảo cảm":"Affinity","Tình duyên, cầu tự, giới tính":"Romance, children, gender","Vật phẩm":"Items","Nhiều người":"Bulk","Thiên Môn":"Heaven Gate","đã mở":"unlocked","{} · Đường trên Hóa Thần: {}":"{} · Higher realms: {}","Hảo cảm hiện tại: {}":"Current affinity: {}","Đen (tối)":"Black (dark)","Trắng (sáng)":"White (light)","Đỏ son":"Red","Lục":"Green","Tím":"Purple","Vàng kim":"Gold","Tiếng Việt":"Tiếng Việt","Nền":"Theme","Màu nhấn":"Accent","Ngôn ngữ":"Language","Tuổi":"Age","Linh thạch":"Spirit stones","Thần thức":"Divine sense","Ngộ tính":"Insight","Khí vận":"Luck","Thân pháp":"Agility","Căn cốt":"Physique","Đạo tâm":"Dao heart","Tâm ma":"Inner demon","Linh thú":"Spirit pet","Ngự thú":"War beast","Luyện trùng":"Insect swarm","Luyện khôi":"Puppet","Luyện thi":"Corpse","Luyện hồn":"Soul","Mộc":"Wood","Thủy":"Water","Hỏa":"Fire","Thổ":"Earth","Lôi":"Thunder","Băng":"Ice","Âm":"Yin","Vô sắc":"Colorless","1 · Phàm":"1 · Mortal","4 · Chân huyết":"4 · True blood","5 · Thần huyết":"5 · Divine blood","6 · Thánh huyết":"6 · Saint blood","Sơ kỳ":"Early","Trung kỳ":"Middle","Hậu kỳ":"Late","Đỉnh phong":"Peak","Khí huyết (%)":"Health (%)","Pháp lực (%)":"Spell power (%)","Linh lực (%)":"Spirit energy (%)","Thân pháp (%)":"Agility (%)","Ngự lực tốn (%)":"Control cost (%)","{}: hãy nhập từ {} đến {}.":"{}: enter {} to {}.","Không tìm thấy con ngự linh này.":"Spirit beast not found.","Cảnh giới":"Realm","Tầng":"Stage","Tư chất":"Aptitude","Thân thiết":"Close","Số tu vi nạp":"Cultivation to feed","Số con":"Amount","Ấp / luyện con mới":"Hatch / refine","Loại":"Type","Giống":"Species","Tư chất / huyết mạch":"Aptitude / bloodline","Ấp ngay":"Hatch now","Không có giống nào cho loại này.":"No species for this type.","Đã xong. Xem trong danh sách.":"Done. See the list.","{} · {} · tư chất {}":"{} · {} · aptitude {}","Chưa có con ngự linh nào.":"No spirit beasts yet.","Tên":"Name","Hệ":"Element","Lưu thay đổi":"Save changes","Đã gửi thay đổi.":"Changes saved.","Nạp tu vi":"Feed cultivation","Nạp liệu":"Feed","Chữa lành":"Heal","Đã chữa lành.":"Healed.","Phục chế (sao chép)":"Duplicate","Đã sao chép.":"Duplicated.","Thả":"Release","Bấm lần nữa để thả":"Press again to release","Kim":"Metal","Phong":"Wind","Lam":"Blue","Nam":"Male","nam":"male","Danh sách":"My beasts","Ấp mới":"Hatch new","Thông tin":"Info","Cảnh giới và tư chất":"Realm and aptitude","Sức mạnh (%)":"Power (%)","Tối đa":"Max out","Trong đàn":"Owned","Chưa chọn con nào.":"Select a spirit beast.","Mod chưa nạp đủ. Hãy tải lại trang.":"The mod is not fully loaded. Reload the page.","Con":"Child","Cha":"Father","Mẹ":"Mother","Anh":"Older brother","Chị":"Older sister","Em":"Younger sibling","Bạn":"You","Bằng hữu":"Friends","Sư phụ":"Master","Kẻ thù":"Enemy","Quen biết":"Acquaintances","Thiếp":"Concubine","Tri kỷ":"Confidant","Con cái":"Children","Gia đình":"Family","Con trai":"Son","Con gái":"Daughter","Anh trai":"Older brother","Chị gái":"Older sister","Em trai":"Younger brother","Em gái":"Younger sister","Vợ":"Wife","Chồng":"Husband","Ông":"Grandfather","Bà":"Grandmother","Cháu trai":"Grandson","Cháu gái":"Granddaughter","Sư huynh":"Senior brother","Sư tỷ":"Senior sister","Sư đệ":"Junior brother","Sư muội":"Junior sister","Bản nhân":"Self","Người thân":"Family","Cải mệnh":"Fate","Tu luyện":"Cultivation","Nhân mạch":"Network","Tài vật":"Goods","Thêm":"More","Hình nền":"Background","Lấy ảnh của":"Portrait of","Độ rõ":"Visibility","Hoặc chọn ảnh từ máy":"Or pick an image file","Không dùng":"None","Ảnh từ máy":"My image","Màu tự chọn":"Custom colour","Đỏ tươi":"Crimson","Cam":"Orange","Nâu":"Brown","Ngọc":"Jade","Chàm":"Indigo","Hồng":"Pink","Mực":"Ink","Không lưu được ảnh này.":"Could not save this image.","Không đọc được ảnh này.":"Could not read this image.","Kẻ Mặt Nạ":"Masked One","Kẻ Che Mặt Nạ":"The Masked One","Người đi cùng 1":"Companion 1","Người đi cùng 2":"Companion 2","Rủ đi cùng":"Invite them","Không rủ":"Nobody","Khiêu chiến Kẻ Che Mặt Nạ":"Challenge the Masked One","Bại trận có thể mất mạng. Bấm lần nữa":"Defeat can kill. Press again","Kẻ Che Mặt Nạ: Hóa Thần viên mãn, trùm, khí huyết rất dày.":"The Masked One: peak Spirit Transformation boss with very high health.","Đang đi cùng: {}":"Travelling with you: {}","không có ai":"nobody","Ước lượng cơ hội thắng: {}%":"Estimated win chance: {}%","Số lần đã thắng: {}":"Victories: {}","Tỉ lệ hiện tại:":"Current chance:","Chọn người để xem tỉ lệ hiện tại.":"Select people to see their current chance.","đã mất":"deceased","đã ở cảnh giới cao nhất":"at the highest realm","chưa mở đường":"path locked","đã ghim":"pinned","Chỉ rủ được 2 người.":"You can invite only 2.","Người đi đánh trùm phải đủ 18 tuổi.":"Boss fighters must be 18 or older.","Đã rủ {} người đi cùng trong 5 năm.":"{} people will travel with you for 5 years.","Bạn sẽ đi một mình.":"You will go alone.","Đang trong một trận đấu.":"A battle is already running.","Chưa mở được trận. Hãy đóng sự kiện đang mở rồi thử lại.":"Could not start the battle. Close the open event and retry.","Kẻ che mặt nạ tan vỡ thành trăm hình. Bạn nhận 20.000 linh thạch.":"The Masked One shatters. You receive 20,000 spirit stones.","Đường trên Hóa Thần của bạn đã mở.":"Your path above Spirit Transformation is open.","Bạn chưa tới Hóa Thần viên mãn nên đường của bạn chưa mở.":"You are not at peak Spirit Transformation, so your path stays locked.","Mở đường cho: {}.":"Path opened for: {}.","Bạn rút lui. Hắn vẫn còn đó.":"You withdrew. He is still there.","Bạn đã bại trận.":"You were defeated.","🌀 Cánh cổng kỳ lạ":"🌀 A strange gate","Một tiếng nói vang khắp trời đất: \"Thế giới này đang bị xâm nhập. Những thế lực lạ đang dần đổ bộ.\"":"A voice echoes: \"This world is being invaded. Strange powers are arriving.\"","Tiếp nhận, lại gần kiểm tra":"Accept and investigate","Chưa đủ năng lực, rút lui":"Not strong enough, withdraw","Báo cho các tông môn":"Warn the sects","Kết cục":"Outcome","📜 Tin truyền khắp nơi":"📜 News spreads","👁 Quỷ Nhãn Dương Gian":"👁 Ghost Eye Yang Jian","Đại trùm Hóa Thần viên mãn đứng giữa phế tích. Sức mạnh gấp 5 lần Kẻ Che Mặt Nạ.":"A peak Spirit Transformation boss stands in the ruins, five times as strong as the Masked One.","Đại trùm Độ Kiếp viên mãn đã trở lại.":"The peak Tribulation boss has returned.","Khiêu chiến (bại trận có thể mất mạng)":"Challenge (defeat can kill)","Tạm lui":"Withdraw","Khiêu chiến Dương Gian (bại trận có thể mất mạng)":"Challenge Yang Jian (defeat can kill)","Xâm nhập: Dương Gian đang ở {}":"Invasion: Yang Jian is at {}","Xâm nhập: biến cố tiếp theo vào năm {}":"Invasion: next event in year {}","Xâm nhập: đã chấm dứt":"Invasion: ended","Xâm nhập: chưa có dấu hiệu":"Invasion: no signs yet","👁 Dương Tiễn":"👁 Erlang Yang Jian","Đại trùm Độ Kiếp viên mãn đã xuất hiện.":"A peak Tribulation boss has appeared.","Khiêu chiến đại trùm (bại trận có thể mất mạng)":"Challenge the great boss (defeat can kill)","Xâm nhập: {} đang ở {}":"Invasion: {} is at {}","Đánh boss":"Bosses","Đội hình":"Team","Khiêu chiến":"Challenge","Đang ở ngay trước mặt bạn":"Right in front of you","Đang ở {}, hãy đi tới đó":"At {}, travel there","Đã đánh bại":"Defeated","Chưa xuất hiện":"Not yet appeared","Xuất hiện vào năm {}":"Appears in year {}","Hóa Thần viên mãn · 150 năm một lần":"Peak Spirit Transformation · every 150 years","Ước lượng thắng: {}%":"Estimated win: {}%","Đã thắng: {}":"Wins: {}","Hóa Thần viên mãn · gấp 5 lần Kẻ Che Mặt Nạ":"Peak Spirit Transformation · 5x the Masked One","Độ Kiếp viên mãn":"Peak Tribulation","Hóa Thần viên mãn · gấp 5 lần Dương Gian nếu bạn ra tay":"Peak Spirit Transformation · 5x Yang Jian if attacked","Đến từ thế giới song song, không chủ động gây chiến":"From a parallel world, will not attack first","Chưa được triệu hồi":"Not yet summoned","🌀 Triệu hồi từ thế giới song song":"🌀 Summoned from a parallel world","Cánh cổng lại sáng lên. Một cô gái bước ra, giữa trán là con mắt đỏ. Nàng tự xưng là Quỷ Nhãn Dương Tỷ, tu vi Hóa Thần viên mãn.":"The gate lights up again. A woman with a red eye on her forehead steps out: Ghost Eye Yang Ty, peak Spirit Transformation.","Trò chuyện với nàng":"Talk to her","Lặng lẽ rời đi":"Leave quietly","Ra tay (mạnh gấp 5 lần Dương Gian, bại trận có thể mất mạng)":"Attack (5x Yang Jian, defeat can kill)","Triều đình":"Imperial court","Dân phu":"Labourer","Lính canh":"Guard","Thư lại":"Clerk","Huyện lệnh":"Magistrate","Tri phủ":"Prefect","Thượng thư":"Minister","Tể tướng":"Chancellor","Thân vương":"Prince","Thái tử":"Crown prince","Hoàng đế":"Emperor","Vào hoàng triều có sẵn":"Join an existing dynasty","Hoàng triều":"Dynasty","Xin vào triều":"Join court","Tự lập hoàng triều (50.000 linh thạch)":"Found a dynasty (50,000 stones)","Tên hoàng triều":"Dynasty name","Lập triều, xưng đế":"Found and take the throne","Chức vị: {}":"Rank: {}","Chức vị":"Rank","Bổng lộc mỗi năm: {} linh thạch":"Yearly salary: {} spirit stones","Đổi chức vị":"Change rank","Thăng một bậc":"Promote","Giáng một bậc":"Demote","Lĩnh bổng lộc":"Collect salary","Rời triều đình":"Leave court","Bấm lần nữa để rời":"Press again to leave","Bá quan của bạn":"Your officials","Người":"Person","Chức":"Office","Phong chức":"Appoint","Bãi chức":"Dismiss","Bạn đang thuộc một triều đình. Hãy rời trước.":"You already serve a court. Leave first.","Hãy nhập tên hoàng triều.":"Enter a dynasty name.","Cần 50.000 linh thạch để lập hoàng triều.":"You need 50,000 spirit stones.","Bạn lập {} và lên ngôi Hoàng đế.":"You founded {} and took the throne.","Bạn vào {}, bắt đầu từ chức thấp nhất.":"You joined {} at the lowest rank.","Bạn chưa thuộc triều đình nào.":"You serve no court.","Chức vị mới: {}.":"New rank: {}.","Chưa đủ một năm để lĩnh bổng lộc.":"Less than a year since last salary.","Lĩnh bổng lộc {} năm: {} linh thạch.":"Salary for {} years: {} spirit stones.","Chỉ phong được chức thấp hơn chức của bạn.":"You can only appoint below your own rank.","{} được phong làm {}.":"{} was appointed {}.","Đã bãi chức.":"Dismissed.","Bạn đã rời triều đình.":"You left the court.","📖 Chỉ giáo nàng":"📖 Teach her","🙏 Thỉnh giáo":"🙏 Ask for guidance","⚔ Tỉ thí":"⚔ Spar","💢 Uy hiếp":"💢 Threaten","🎓 Thu làm đệ tử":"🎓 Take as disciple","💞 Kết làm đạo lữ":"💞 Become Dao companions","Hoàng tộc":"Royal house","Triều thần":"Courtiers","Quốc sử":"Annals","Năm thứ":"Reign year","Thế":"Standing","Hộ quốc":"Guardian sect","Quốc sư":"Royal preceptor","✓ Bạn là cung phụng của triều này":"✓ You serve this court","Hoàng tử":"Prince","Công chúa":"Princess","Cấm vệ":"Royal guard","Cung phụng":"Retainer","Quốc sử chưa ghi gì.":"No annals yet.","Làm quen":"Meet","Thù ghét":"Hostile","Thu đệ tử":"Take disciple","♥ Tối đa":"♥ Max","Cả triều +10 hảo cảm ({} người)":"Whole court +10 affinity ({})","Cả nhóm +10 ({})":"Group +10 ({})","Cả nhóm tối đa":"Max group","Đã chỉnh hảo cảm của {} người.":"Affinity changed for {} people.","Đã tăng 10 hảo cảm với {} người trong cung.":"+10 affinity with {} courtiers.","Đã làm quen. Giờ bạn có thể tương tác với người này.":"Met. You can now interact.","Chưa gặp được người này.":"Could not meet this person.","Năm {}":"Year {}","Kiếp này game chưa có hoàng tộc nào thức dậy. Hãy ghé một kinh đô trong game.":"No royal house has awakened in this life. Visit a capital in game."};
// Từ của game nằm lẫn trong câu (cảnh giới, tầng…)
const TU = [
  ['Phàm Nhân', 'Mortal'], ['Luyện Khí', 'Qi Refining'], ['Trúc Cơ', 'Foundation'], ['Kim Đan', 'Golden Core'], ['Nguyên Anh', 'Nascent Soul'], ['Hóa Thần', 'Spirit Transformation'],
  ['Luyện Hư', 'Void Refinement'], ['Hợp Thể', 'Body Integration'], ['Đại Thừa', 'Great Ascension'], ['Độ Kiếp', 'Tribulation'],
  ['sơ kỳ', 'early'], ['trung kỳ', 'middle'], ['hậu kỳ', 'late'], ['đỉnh phong', 'peak'], ['viên mãn', 'perfected'], ['tầng', 'layer'], ['tu vi', 'cultivation'],
];
const KHUON = Object.entries(EN).filter(([k]) => k.includes('{}')).sort((a, b) => b[0].replaceAll('{}', '').length - a[0].replaceAll('{}', '').length)
  .map(([k, v]) => [new RegExp(`^${k.split('{}').map((x) => x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('(.*?)')}$`), v]);
const CAU = Object.entries(EN).filter(([k]) => k.length >= 10 && !k.includes('{}')).sort((a, b) => b[0].length - a[0].length);
const khongDau = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
// Tên riêng (người, vật phẩm, linh thú) viết không dấu khi xem tiếng Anh
let tenRieng = new Set();
function gomTen(tt) {
  const run = tt?.state?.()?.run;
  if (!run) return;
  const c = tt.game.readCtx?.()?.content;
  tenRieng = new Set([
    run.nhanVat?.ten,
    ...Object.values(run.npc ?? {}).map((n) => n.ten),
    ...(run.nhanVat?.familiars ?? []).map((f) => f.name),
    ...[...(c?.items?.values() ?? []), ...(c?.enemies?.values() ?? [])].map((d) => d.ten),
  ].filter(Boolean));
}
function dichEn(t, sau = 0) {
  const goc = t.trim();
  if (!goc) return t;
  let r;
  if (Object.hasOwn(EN, goc)) r = EN[goc];
  else if (tenRieng.has(goc)) r = khongDau(goc);
  else if (goc.includes('\n')) r = goc.split('\n').map((x) => dichEn(x, sau + 1)).join('\n');
  else if (sau < 4) {
    const dem = goc.match(/^(.*\D) (\d+)$/);
    if (dem && Object.hasOwn(EN, dem[1])) return t.replace(goc, `${EN[dem[1]]} ${dem[2]}`);
    for (const [re, v] of KHUON) {
      const m = goc.match(re);
      if (!m) continue;
      let i = 0;
      r = v.replaceAll('{}', () => dichEn(m[++i] ?? '', sau + 1));
      break;
    }
    // Chuỗi ghép: dịch từng mảnh
    if (r === undefined) {
      const manh = goc.split(/( · | → | — |, | \(|\)|: )/);
      if (manh.length > 1) r = manh.map((x) => dichEn(x, sau + 1)).join('');
    }
  }
  if (r === undefined) {
    r = goc;
    // Câu dài nằm chung với biểu tượng, giờ giấc
    for (const [vi, en] of CAU) r = r.replaceAll(vi, () => en);
    for (const [vi, en] of TU) r = r.replace(new RegExp(vi, 'gi'), en);
  }
  return t.replace(goc, () => r);
}
const dich = (t) => (giaoDien().ngu === 'en' ? dichEn(String(t)) : t);
const bao = (tt, t) => {
  gomTen(tt);
  tt.ui?.toast(dich(t));
};

const daTheoDoi = new WeakMap();
function theoDoiNgonNgu(goc, tt) {
  daTheoDoi.get(goc)?.();
  const goiNho = new WeakMap();
  const doi = (vat, khoa, doc, ghi) => {
    const nay = doc();
    if (!nay) return;
    let o = goiNho.get(vat);
    if (!o) goiNho.set(vat, (o = {}));
    let m = o[khoa];
    // Chữ bị viết lại thì lấy bản mới làm gốc
    if (!m || (nay !== m.vi && nay !== m.en)) m = o[khoa] = { vi: nay, en: dichEn(nay) };
    const moi = giaoDien().ngu === 'en' ? m.en : m.vi;
    if (nay !== moi) ghi(moi);
  };
  const chay = () => {
    quan.disconnect();
    gomTen(tt);
    const w = document.createTreeWalker(goc, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) {
      if (n.parentNode.nodeName !== 'STYLE') doi(n, 'chu', () => n.nodeValue, (v) => (n.nodeValue = v));
    }
    for (const x of goc.querySelectorAll('[placeholder],[aria-label]')) {
      for (const a of ['placeholder', 'aria-label']) doi(x, a, () => x.getAttribute(a), (v) => x.setAttribute(a, v));
    }
    quan.observe(goc, { childList: true, subtree: true, characterData: true });
  };
  const quan = new MutationObserver(chay);
  goc.addEventListener('ctv-ngu', chay);
  chay();
  const huy = () => {
    quan.disconnect();
    goc.removeEventListener('ctv-ngu', chay);
  };
  daTheoDoi.set(goc, huy);
  return huy;
}
