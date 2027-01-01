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
    mod.addContent({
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
    mod.modify('damage', ({ attacker, value }) => (attacker.ma === 'ta' ? (value * chiSo(tt).satThuong) / 100 : value));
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

// ——— Sự kiện 50 năm: Kẻ Che Mặt Nạ ———
const CHU_KY = 50;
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
    data.kyMoc ??= nam + CHU_KY;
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
    } else if (chon === 'ngo_loi') dong.push('Cột lôi tắt dần, bạn chưa ngộ ra. Hẹn 50 năm sau.');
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
  k.nut(`Nghênh chiến (trận thật) — ước lượng ${uocLuong(tt, tt.state().run)}%\nRủ người đi cùng ở Thêm → Kẻ Mặt Nạ. Bại trận có thể mất mạng.`, () => {
    // Đặt lại mốc 50 năm rồi mới mở trận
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
  ['Tu luyện', 'Cày chay và Kẻ Che Mặt Nạ', ['Bật Chế độ cày chay ở màn Mod, tải lại game.', 'Tu đến Hóa Thần viên mãn.', 'Rủ 2 người ở Thêm → Kẻ Mặt Nạ, rồi khiêu chiến hoặc chờ kỳ biến mỗi 50 năm.', 'Thắng hoặc ngộ thành công thì đường mở.'], 'Ngộ thiên lôi không cần giết và không bị thương.'],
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

const MOI = ['Kẻ Che Mặt Nạ thành trùm đánh thật, rủ được 2 người', 'Xem % đột phá hiện tại của NPC', 'Chỉnh % đột phá cho người bạn chọn', 'Sự kiện 50 năm: Kẻ Che Mặt Nạ', 'Trang hướng dẫn có tìm kiếm', 'Khung cập nhật mod'];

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
  the('Thử kỳ biến', tt.ui.kit.button({ text: 'Gọi Kẻ Che Mặt Nạ ngay', kind: 'flat', onClick: () => (tuyChon.cay_chay ? tt.ui.toast('Chế độ cày chay: hãy chờ đủ 50 năm.') : moKyBien(tt, true)) }));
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
    if (moc === undefined) tt.game.modAction(ID, 'ky', { chon: 'dat_moc' });
    else if (run.nam >= moc && !daHoi) {
      daHoi = true;
      moKyBien(tt, false);
    } else if (run.nam < moc) daHoi = false;
  };
  setInterval(xet, 2000);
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
  const ban = globalThis.nghichThienCapNhat?.dang ?? '4.1.1';
  if (nho.doc('ban_da_xem', '') !== ban) {
    const k = hop(`🎉 Đã cập nhật: bản ${ban}`);
    k.chu(MOI.map((x) => `• ${x}`).join('\n'));
    k.nut('Đã hiểu', () => {
      nho.ghi('ban_da_xem', ban);
      k.dong();
    });
  }
  hoiCapNhat(tt, false);
}

// ——— Trận đánh thật với Kẻ Che Mặt Nạ ———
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

function danhMatNa(tt, ctx, _args, h) {
  if (ctx.run.tran) loi(tt, 'Đang trong một trận đấu.');
  const data = { ...(h.data() ?? {}) };
  data.dangDau = { ban: dsDongHanh(ctx.run) };
  h.setData(data);
  // Lỗi mở trận được bắt lại để game không tắt mod
  try {
    h.openEncounter('ev.chinh_tu_vi_mat_na', {});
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

function moTranMatNa(tt) {
  ketQua = '';
  tt.game.modAction(ID, 'mat_na_danh', {});
  if (!ketQua) return;
  // Ẩn bảng nổi để thấy màn chiến đấu
  document.getElementById('ctv-cua-so')?.style.setProperty('display', 'none');
}

function veMatNa(tt) {
  const k = tao('div', { className: 'ctv-page' });
  const tin = tao('div', { className: 'ctv-the' });
  const chon = [tao('select'), tao('select')];
  const the2 = tao('div', { className: 'ctv-the ctv-o2' }, nhanCho('Người đi cùng 1', chon[0]), nhanCho('Người đi cùng 2', chon[1]));
  const ru = nutBam('Rủ đi cùng', () => {
    ketQua = '';
    tt.game.modAction(ID, 'mat_na_ru', { ids: chon.map((x) => x.value) });
    if (ketQua) bao(tt, ketQua);
    ve();
  });
  const danh = nutBam('Khiêu chiến Kẻ Che Mặt Nạ', (e) => {
    if (e.target.dataset.hoi) {
      delete e.target.dataset.hoi;
      e.target.textContent = 'Khiêu chiến Kẻ Che Mặt Nạ';
      return moTranMatNa(tt);
    }
    e.target.dataset.hoi = '1';
    e.target.textContent = 'Bại trận có thể mất mạng. Bấm lần nữa';
  }, true);
  k.append(tin, the2, ru, danh);
  let cuNguoi = '';
  let cuTin = '';
  const ve = () => {
    const run = tt.state().run;
    k.hidden = !run;
    if (!run) return;
    const ds = Object.entries(run.npc).filter(([, n]) => n.song && !n.chuaGap && tuoiCua(run, n) >= 18).sort((a, b) => b[1].canhGioi - a[1].canhGioi);
    const R = tt.core['kernel/realms'];
    const moi = ds.map(([id, n]) => `${id}${n.canhGioi}`).join() + dsDongHanh(run);
    if (moi !== cuNguoi) {
      cuNguoi = moi;
      chon.forEach((sel, i) => {
        sel.replaceChildren(new Option('Không rủ', ''), ...ds.map(([id, n]) => new Option(`${n.ten} · ${R.tenCanhGioi(n.canhGioi, n.tieuCanhGioi)}`, id)));
        sel.value = dsDongHanh(run)[i] ?? '';
      });
    }
    const di = dsDongHanh(run).map((id) => run.npc[id]?.ten).filter(Boolean).join(', ');
    const dong = [
      `Kẻ Che Mặt Nạ: Hóa Thần viên mãn, trùm, khí huyết rất dày.`,
      `Đang đi cùng: ${di || 'không có ai'}`,
      `Ước lượng cơ hội thắng: ${uocLuong(tt, run)}%`,
      `Số lần đã thắng: ${run.modData?.[ID]?.thangMatNa ?? 0}`,
    ];
    if (dong.join() === cuTin) return;
    cuTin = dong.join();
    tin.replaceChildren(tao('h4', { textContent: 'Kẻ Che Mặt Nạ' }), ...dong.map((x) => tao('div', { textContent: x })));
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
  const NHOM_MUC = [
    ['Bản thân', 'nguoi', [['Nhân vật', [nv.khung]], ['Cải mệnh', [the('Thiên Đạo ban thưởng', true, veCaiMenh(tt)), the('Thọ nguyên và linh căn', true, veThoCan(tt, () => ''))]], ['Tu luyện', [banThan.khung]], ['Tâm ma', [ma.khung]]]],
    ['Nhân mạch', 'nhom', [['Từng người', [chon, oNguoi.khung, tin,
      the('Tu vi và cảnh giới', true, so, hang, cong),
      the('Thọ nguyên và linh căn', false, veThoCan(tt, () => chon.value)),
      the('Hảo cảm', false, hc),
      the('Tỉ lệ đột phá', false, veTiLe(tt, () => [chon.value])),
      the('Tình duyên, cầu tự, giới tính', false, duyen)]], ['Nhiều người', [giup('Nhiều người'), nhieu.khung, the('Tỉ lệ đột phá cho người đã tick', false, veTiLe(tt, () => nhieu.ids()))]], ['Hồi sinh', [hoi.khung]]]],
    ['Ngự linh', 'thu', [['Ngự linh', [nl.khung]]]],
    ['Tài vật', 'tui', [['Vật phẩm', [veKho(tt)]]]],
    ['Thêm', 'them', [['Giao diện', [gdien.khung]], ['Kẻ Mặt Nạ', [matNa.khung]], ['Thiên Môn', [giup('Thiên Môn'), troi.khung]], ['Hướng dẫn', [veHuongDan(tt)]]]],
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
const EN = {"Thêm ▾":"More ▾","Hạ phẩm":"Low grade","Trung phẩm":"Middle grade","Thượng phẩm":"High grade","Hoàn Mỹ":"Perfect","Sát thương gây ra (%)":"Damage dealt (%)","Pháp lực / lực thể tu (%)":"Spell / body power (%)","Uy lực chiêu công pháp (%)":"Technique skill power (%)","Linh lực hồi mỗi lượt (%)":"Spirit energy regen per turn (%)","Linh lực tối đa trong trận (%)":"Max spirit energy in battle (%)","Linh lực tốn khi dùng chiêu (%)":"Skill spirit energy cost (%)","Tốc độ tu luyện (%)":"Cultivation speed (%)","Luyện Hư":"Void Refinement","Hợp Thể":"Body Integration","Đại Thừa":"Great Ascension","Độ Kiếp":"Tribulation","Phá không":"Void walking","Đường trên Hóa Thần chưa mở (mở trong Mod → Hệ thống nghịch thiên)":"Realms above Spirit Transformation are locked (unlock in Mod → Defy Heaven System)","Không có vật phẩm này.":"No such item.","Số lượng từ 1 đến 999.":"Amount must be 1 to 999.","Đã nhận {} × {}.":"Received {} × {}.","Thiên Đạo nhường bạn {} linh thạch.":"Heaven grants you {} spirit stones.","Hệ thống nghịch thiên":"Defy Heaven System","Lên 1 tầng":"Up 1 stage","Mở đường trên Hóa Thần":"Unlock higher realms","Đột phá":"Breakthrough","Kết giao ngay":"Befriend now","Thu đệ tử ngay":"Take disciple now","Hãy mở đường trên Hóa Thần trước.":"Unlock the higher realms first.","Hãy nhập số từ 1 đến 1.000.000.000.":"Enter a number from 1 to 1,000,000,000.","Tỉ lệ phải từ 1% đến 100%.":"Chance must be 1% to 100%.","Bạn đã ở cảnh giới cao nhất.":"You are already at the highest realm.","Đột phá thất bại. Không mất gì, có thể thử lại.":"Breakthrough failed. Nothing lost, try again.","Đột phá thành công: {}{}":"Breakthrough succeeded: {}{}","Đột phá thất bại, thân tử đạo tiêu.":"Breakthrough failed. You have perished.","Đột phá thất bại (chịu hậu quả theo game).":"Breakthrough failed (game penalties apply).","Phải từ Trúc Cơ trở lên mới trùng kết được.":"Re-condensing requires Foundation Establishment or higher.","Trùng kết thất bại. Vẫn là {}, không mất gì.":"Re-condensing failed. Still {}, nothing lost.","Trùng kết thành công: {} → {}":"Re-condensing succeeded: {} → {}","Hãy nhập khí huyết từ 1 đến 1.000.000.000.000.":"Enter health from 1 to 1,000,000,000,000.","{}: hãy nhập từ 0 đến 1.000.000.":"{}: enter 0 to 1,000,000.","Không tìm thấy người này.":"Person not found.","Hãy nhập số hảo cảm.":"Enter an affinity value.","Người này đã ở cảnh giới cao nhất.":"This person is already at the highest realm.","Hai người đã là bằng hữu.":"You are already friends.","Hai người đã có quan hệ thân hơn bằng hữu.":"Your bond is already closer than friendship.","Game không cho đổi quan hệ với người này (người thân, luật sư môn…).":"The game does not allow changing this relationship (family, sect rules…).","Đã kết giao với {}.":"You befriended {}.","{} đã bái bạn làm sư phụ.":"{} is now your disciple.","Chưa vào kiếp nào.":"No active life.","Hãy chọn một người trước.":"Select a person first.","Cả hai phải đủ 18 tuổi.":"Both must be at least 18.","Đây là người thân của bạn.":"This person is your family.","Giới tính không hợp lệ.":"Invalid gender.","nữ":"female","{} nay là {}.":"{} is now {}.","Hai người đã là đạo lữ.":"You are already Dao companions.","{} chưa nhận lời. Có thể tỏ lại ngay.":"{} has not accepted. You can try again now.","{} đã nhận lời, hai người kết thành đạo lữ.":"{} accepted. You are now Dao companions.","{} đã có tình ý với bạn.":"{} now has feelings for you.","Chỉ cầu tự được với đạo lữ.":"You can only try for a child with a Dao companion.","Chưa có duyên. Có thể cầu tự lại ngay.":"Not this time. You can try again now.","Đứa trẻ đã chào đời.":"The child has been born.","Đã có tin vui, đứa trẻ sẽ sinh khi thời gian trôi.":"Good news: the child will be born as time passes.","Có tin vui với {}. Một năm nữa sinh.":"Good news with {}. Birth in one year.","Không còn dữ liệu của người này.":"No data left for this person.","Người này vẫn còn sống.":"This person is still alive.","{} đã sống lại, {} tuổi.":"{} is alive again, age {}.","Tìm người đã khuất theo tên, quan hệ…":"Search the departed by name or relation…","Xoá oán thù khi hồi sinh":"Clear grudges on revival","Đã hồi sinh {} người.":"Revived {} people.","Đã hồi sinh.":"Revived.","🕯 Cõi U Minh":"🕯 Netherworld","{} hồn đang chờ được gọi về":"{} souls waiting to be called back","Chưa có ai khuất núi. Mọi người vẫn bình an.":"Nobody has passed away. Everyone is safe.","Hồi sinh cả {} người":"Revive all {} people","· mất năm {}":"· died in year {}","Thu gọn ▲":"Collapse ▲","Xem thêm ▼":"Show more ▼","Hồi sinh":"Revive","Cảnh giới lúc mất: {}":"Realm at death: {}","Hưởng dương {} tuổi":"Died at age {}","Ra đi vì hết thọ nguyên":"Died of old age","Hảo cảm với bạn: {}":"Affinity toward you: {}","Khi trở về: người già được trẻ lại, người mất khi còn nhỏ giữ nguyên tuổi.":"On return the old become young again; those who died as children keep their age.","Không tìm thấy ai.":"No one found.","Bấm lần nữa để hồi sinh {} người":"Press again to revive {} people","Hãy nhập số từ 0 đến 10.000.":"Enter a number from 0 to 10,000.","đang bật":"on","đang tắt":"off","Tâm ma của bạn: {} · Khoá không cho tăng: {}":"Your inner demon: {} · Lock against increase: {}","Đặt bằng số này":"Set to this number","Tăng thêm":"Increase","Giảm bớt":"Decrease","Xoá sạch":"Clear all","Bật / tắt khoá":"Toggle lock","Tâm ma (bản thân)":"Inner demon (you)","Lương":"Liang","Bắc Minh":"Northern Abyss","Đại Ung":"Great Yong","Thịnh":"Sheng","Viêm":"Yan","còn nguyên":"intact","đã vỡ":"broken","trong tay bạn":"in your hands","Bản game này chưa có Năm khóa Thiên Môn. Hãy tải lại trang để cập nhật.":"This game version has no Five Heaven Gate Locks. Reload the page to update.","Kiếp này đã chốt kết, không đổi khóa được nữa.":"This life's ending is fixed; locks can no longer change.","Kiếp này đã chốt một kết rồi.":"This life already has a fixed ending.","Game không nhận kết này.":"The game rejected this ending.","Cả năm khóa":"All five locks","Khóa {}":"Lock {}","(bước qua cửa được)":"(you can pass the gate)","chưa định":"undecided","Khóa {}: {}":"Lock {}: {}","Kết đã chốt: {}":"Fixed ending: {}","Còn nguyên":"Intact","Phá vỡ":"Break","Giữ trong tay":"Hold","Chốt kết này (bấm 2 lần)":"Fix this ending (press twice)","Kết đã chốt thì không đổi được. Bấm lần nữa để xác nhận.":"A fixed ending cannot be changed. Press again to confirm.","Năm khóa Thiên Môn (của game)":"Five Heaven Gate Locks (from the game)","Đã mở đường: Luyện Hư → Hợp Thể → Đại Thừa → Độ Kiếp.":"Unlocked: Void Refinement → Body Integration → Great Ascension → Tribulation.","Đã đóng đường trên Hóa Thần.":"Higher realms locked.","Người này đã qua đời.":"This person has passed away.","Không đổi: {}":"Unchanged: {}","Ngẫu nhiên theo game":"Random (game rules)","Không mất gì":"Lose nothing","Chịu hậu quả theo game (có thể chết)":"Game penalties (may die)","Lên 1 bậc":"Up 1 grade","Giữ nguyên":"Keep","Khí huyết tối đa hiện tại: {}":"Current max health: {}","Tự đột phá":"Self breakthrough","Tỉ lệ thành công (1–100%)":"Success chance (1–100%)","Phẩm chất nếu thành (từ Trúc Cơ)":"Grade on success (Foundation and above)","Nếu thất bại":"On failure","Đột phá ngay":"Break through now","Trùng kết":"Re-condense","Phẩm chất nếu thành":"Grade on success","Khí huyết":"Health","Số khí huyết":"Health amount","Cộng thêm":"Add","Trả về gốc":"Reset","Chiêu không cần đợi lượt hồi":"Skills have no cooldown","Đã trả chỉ số về gốc.":"Stats reset.","Đã áp dụng chỉ số.":"Stats applied.","Chiến đấu và tu luyện (100 = giữ nguyên)":"Combat and cultivation (100 = unchanged)","Áp dụng":"Apply","Cháu, chắt":"Grandchildren","Đạo lữ, thiếp":"Companions, concubines","Đệ tử":"Disciples","Tất cả":"All","mở":"unlock","đóng":"locked","Đã {} đường trên Hóa Thần cho {} người.":"Higher realms: {} for {} people.","Đã làm cho {} người.":"Done for {} people.","Bỏ qua {} người (đã mất, đã tột đỉnh hoặc chưa mở đường trên Hóa Thần).":"Skipped {} people (dead, at peak, or higher realms locked).","Tìm tên hoặc quan hệ":"Search name or relation","· đã mở đường":"· unlocked","{} · {} · {} · hảo cảm {}{}":"{} · {} · {} · affinity {}{}","Đã chọn {} người":"{} selected","Không có ai trong nhóm này.":"No one in this group.","Chưa chọn ai.":"Nobody selected.","Làm cho nhiều người cùng lúc":"Apply to many people","Chọn hết":"Select all","Bỏ chọn":"Clear selection","Cộng tu vi":"Add cultivation","Lên đỉnh":"To peak","Đột phá đại cảnh giới":"Major breakthrough","Đóng đường trên Hóa Thần":"Lock higher realms","Cộng hảo cảm":"Add affinity","Đặt hảo cảm bằng":"Set affinity to","Anh chị em":"Siblings","Cháu":"Grandchild","Chắt":"Great-grandchild","Chưa có quan hệ":"No relation","Tìm tên hoặc quan hệ: con, cháu, đạo lữ…":"Search name or relation: child, companion…","Đang chọn: {} · Đổi người ▾":"Selected: {} · Change ▾","Chọn người ▾":"Choose person ▾","mất năm {}":"died in year {}","{} người":"{} people","Không tìm thấy ai. Thử tên khác hoặc bấm Tất cả.":"No one found. Try another name or press All.","Đạo lữ":"Dao companion","Người này không còn sống.":"This person is no longer alive.","Đã thêm {} năm thọ nguyên.":"Added {} years of lifespan.","Linh căn đã đổi: {}.":"Spirit root changed: {}.","Số năm thọ thêm":"Extra lifespan years","Tăng tuổi thọ":"Extend lifespan","Phẩm linh căn":"Spirit root grade","Đổi linh căn":"Change spirit root","Cải mệnh một lần: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh.":"Change fate: inner demon 0, +1,000 years, cultivation to peak.","Nhận linh thạch: nhập số rồi bấm.":"Get spirit stones: enter a number, then press.","Tăng tuổi thọ: cộng số năm và gỡ phần thọ đã bị tổn.":"Extend lifespan: adds years and restores lost lifespan.","Đổi linh căn: chọn phẩm, game rút lại hệ và ưu tiên hệ cũ.":"Change spirit root: pick a grade; elements are rerolled, favoring old ones.","Cộng số: thêm đúng lượng tu vi đã nhập.":"Add amount: adds exactly the cultivation entered.","Lên 1 tầng hoặc lên đỉnh: tăng trong cảnh giới hiện tại.":"Up 1 stage or to peak: within the current realm.","Từ Hóa Thần trở lên cần mở đường trước.":"Above Spirit Transformation, unlock first.","Cộng thêm hoặc đặt mức tình cảm của người đang chọn với bạn.":"Add or set the selected person's affinity toward you.","Tỏ lòng: chọn tỉ lệ, có thể kết đạo lữ luôn.":"Confess: choose a chance; may become companions at once.","Cầu tự: chỉ với đạo lữ, có thể sinh ngay.":"Child: companions only, can be born at once.","Yêu cầu cả hai đủ 18 tuổi.":"Both must be 18 or older.","Chọn nhóm, tick người cần làm rồi bấm việc muốn thực hiện.":"Pick a group, tick people, then press an action.","Đổi nhóm sẽ bỏ chọn cũ để tránh làm nhầm.":"Changing group clears the selection to avoid mistakes.","Đặt trạng thái từng khóa hoặc cả năm khóa.":"Set each lock, or all five.","Kết đã chốt thì không đổi lại được, nên xuất bản lưu trước.":"A fixed ending is permanent, so export your save first.","ⓘ Xem tác dụng và cách dùng":"ⓘ Effects and how to use","Chúc mừng năm mới!":"Happy New Year!","Đạo hữu năm nay đột phá thuận lợi. Nhớ nghỉ mắt giữa các lần bế quan.":"Smooth breakthroughs this year. Rest your eyes between seclusions.","Lễ Tình nhân":"Valentine's Day","Đừng quên hỏi thăm đạo lữ, và người thương ngoài đời.":"Check on your companion, and your loved one in real life.","Quốc tế Phụ nữ":"International Women's Day","Gửi một lời chúc đến những người phụ nữ quanh bạn nhé.":"Send a kind word to the women around you.","Ngày Thống nhất 30/4":"Reunification Day, April 30","Nghỉ lễ vui vẻ, đi đường cẩn thận.":"Enjoy the holiday and travel safely.","Quốc khánh 2/9":"National Day, September 2","Chúc đạo hữu ngày lễ vui.":"Happy holiday, fellow cultivator.","Phụ nữ Việt Nam":"Vietnamese Women's Day","Một lời chúc nhỏ cũng đủ làm ai đó vui.":"A small wish can make someone's day.","Đêm Halloween":"Halloween Night","Âm khí đang thịnh, coi chừng tâm ma. Đừng thức quá khuya.":"Yin energy is strong; beware your inner demon. Don't stay up late.","Đêm Giáng sinh":"Christmas Eve","Chúc đạo hữu một đêm ấm áp.":"Have a warm evening.","Giáng sinh vui vẻ!":"Merry Christmas!","Dành chút thời gian cho người thân nhé.":"Spend some time with family.","Đêm Giao thừa dương lịch":"New Year's Eve","Sắp sang năm mới. Nhớ xuất bản lưu để giữ lại hành trình năm nay.":"The new year is near. Export your save to keep this year's journey.","Chúc mừng Tết Nguyên Đán!":"Happy Lunar New Year!","Vạn sự như ý, đạo hữu nhớ dành thời gian cho gia đình.":"Best wishes; remember to make time for family.","Tết Trung Thu":"Mid-Autumn Festival","Trăng tròn, nhớ ăn miếng bánh cùng người nhà.":"The moon is full; share a mooncake with family.","Mở Hệ thống nghịch thiên":"Open Defy Heaven System","Thu nhỏ":"Zoom out","Về cỡ 100%":"Reset to 100%","Phóng to":"Zoom in","Đóng":"Close","☯ Nghịch thiên":"☯ Defy Heaven","Nghịch thiên cải mệnh":"Defy fate","Cải mệnh: tâm ma về 0, thọ thêm 1.000 năm, tu vi lên đỉnh cảnh giới.":"Change fate: inner demon 0, +1,000 years, cultivation to realm peak.","Số linh thạch nhận thêm":"Spirit stones to receive","Nhận linh thạch":"Get spirit stones","Chưa xếp bậc":"Unranked","Phàm":"Mortal","Hoàng":"Yellow","Huyền":"Mystic","Địa":"Earth","Thiên":"Heaven","Tiên":"Immortal","Thần":"Divine","Nghịch Thiên":"Heaven-Defying","Đan dược":"Pills","Linh dược":"Spirit herbs","Nguyên liệu":"Materials","Yêu tài":"Beast parts","Công pháp":"Techniques","Pháp khí":"Artifacts","Phù lục":"Talismans","Đơn phương":"Recipes","Trữ vật":"Storage","Dụng cụ":"Tools","Phương tiện":"Vehicles","Dị hỏa":"Strange flames","Đặc sản":"Specialties","Lệnh bài":"Tokens","Trận văn":"Array patterns","Trứng thú":"Beast eggs","Trận bàn":"Array plates","Linh kiện khôi lỗi":"Puppet parts","Khác":"Other","Đan dược: mở Túi đồ, chọn viên đan rồi dùng. Đan uống nhiều dễ bị kháng thuốc, tác dụng giảm dần.":"Pills: open the Bag, pick one and use it. Heavy use builds resistance.","Linh dược: giữ để luyện đan hoặc dùng cho việc cần dược liệu.":"Spirit herbs: keep for alchemy or tasks needing herbs.","Nguyên liệu: dùng khi luyện chế. Có đủ nguyên liệu và phương thì mới luyện được.":"Materials: used in crafting, along with the right recipe.","Yêu tài: nguyên liệu lấy từ yêu thú, dùng để luyện chế hoặc bán.":"Beast parts: from beasts; craft with them or sell.","Công pháp: mở Túi đồ để học hoặc trang bị. Trang bị xong mới có linh lực và chiêu.":"Techniques: learn or equip from the Bag to gain energy and skills.","Pháp khí: mở Túi đồ và trang bị. Chiêu của pháp khí dùng trong giao chiến.":"Artifacts: equip from the Bag; their skills are used in battle.","Phù lục: mang theo trong túi, dùng khi giao chiến.":"Talismans: carry them and use in battle.","Đơn phương: dùng một lần để học công thức, sau đó luyện chế được món tương ứng.":"Recipes: use once to learn, then craft the item.","Trữ vật: mang theo là tăng số ô túi. Chỉ món tốt nhất có tác dụng, không cộng dồn.":"Storage: adds bag slots. Only the best one counts.","Dụng cụ luyện chế: giữ trong túi để làm nghề tương ứng.":"Crafting tools: keep in the bag to practice the craft.","Phương tiện: có trong người thì đi lại nhanh hơn.":"Vehicles: travel faster while carried.","Dị hỏa: hỗ trợ luyện đan, luyện bảo. Chỉ món tốt nhất được tính.":"Strange flames: help alchemy and forging. Only the best counts.","Trứng thú: đem ấp để có linh thú.":"Beast eggs: hatch them for spirit beasts.","Trận bàn: dùng để bày trận.":"Array plates: used to set formations.","Trận văn: lắp vào khôi lỗi.":"Array patterns: install into puppets.","Linh kiện khôi lỗi: lắp khi chế hoặc nâng cấp khôi lỗi.":"Puppet parts: fit them when building or upgrading puppets.","Mô tả":"Description","Tác dụng khi dùng":"Effect on use","Khi giao chiến":"In battle","Khi bế quan":"In seclusion","Khi đột phá":"On breakthrough","Chiêu đi kèm":"Included skills","Chỉ số":"Stats","Linh lực gốc mỗi lượt: {}":"Base spirit energy per turn: {}","Thêm {} ô túi":"+{} bag slots","Tốc độ đi lại: {}":"Travel speed: {}","Bay được":"Can fly","Vượt biển được":"Can cross seas","Cộng {} điểm luyện đan, luyện bảo":"+{} alchemy and forging","Cách dùng":"How to use","Giữ trong túi. Game không ghi cách dùng riêng cho loại này.":"Keep in the bag. The game gives no specific use.","Dùng được ngay giữa trận đấu.":"Usable during battle.","Chọn viên này khi bế quan tu luyện.":"Select it when entering seclusion.","Chọn khi bế quan để luyện hóa, mỗi năm một viên.":"Select in seclusion to refine, one per year.","Chọn khi xung kích đại cảnh giới.":"Select when attempting a major breakthrough.","Có tác dụng ngay khi còn nằm trong túi.":"Works while in the bag.","Yêu cầu và thông tin":"Requirements and info","Hợp cảnh giới: {}":"Suited realm: {}","Giá gốc: {} linh thạch":"Base price: {} spirit stones","Công dụng khác, nơi cần đến":"Other uses","Tìm tên vật phẩm…":"Search item name…","Mọi loại":"All types","‹ Trước":"‹ Previous","Bậc {}":"Rank {}","▲ Ẩn giải thích":"▲ Hide explanation","▼ Bấm để xem tác dụng và cách dùng":"▼ Show effects and how to use","Lấy":"Take","Không tìm thấy. Thử từ ngắn hơn hoặc bấm Tất cả.":"Not found. Try a shorter word or press All.","Trang {}/{} · {} món":"Page {}/{} · {} items","Cộng số trên":"Add amount","Hảo cảm (-100 đến 100)":"Affinity (-100 to 100)","Cộng":"Add","Trừ":"Subtract","Đặt bằng":"Set to","Thành công thì kết đạo lữ luôn":"Become companions on success","Sinh ngay, không chờ một năm":"Born at once, no one-year wait","Nữ":"Female","Bỏ qua thù ghét (tộc, tông, môn quy)":"Ignore hostility (clan, sect, rules)","Đổi giới tính":"Change gender","Quan hệ (làm ngay)":"Relationship (instant)","Tỏ lòng":"Confess","Tỉ lệ thành công (%)":"Success chance (%)","Tỏ lòng ngay":"Confess now","Cầu tự (với đạo lữ)":"Child (with companion)","Tỉ lệ có con (%)":"Conception chance (%)","Cầu tự ngay":"Try for a child now","Dùng % này cho nút Cầu tự của game":"Use this % for the game's child button","Trả nút của game về gốc":"Reset the game's button","Nhân vật":"Character","Ngự linh":"Spirit beasts","Giao diện":"Appearance","Bản thân":"Myself","Thiên Đạo ban thưởng":"Heaven's rewards","Thọ nguyên và linh căn":"Lifespan and spirit root","Từng người":"People","Tu vi và cảnh giới":"Cultivation and realm","Hảo cảm":"Affinity","Tình duyên, cầu tự, giới tính":"Romance, children, gender","Vật phẩm":"Items","Nhiều người":"Bulk","Thiên Môn":"Heaven Gate","đã mở":"unlocked","{} · Đường trên Hóa Thần: {}":"{} · Higher realms: {}","Hảo cảm hiện tại: {}":"Current affinity: {}","Đen (tối)":"Black (dark)","Trắng (sáng)":"White (light)","Đỏ son":"Red","Lục":"Green","Tím":"Purple","Vàng kim":"Gold","Tiếng Việt":"Tiếng Việt","Nền":"Theme","Màu nhấn":"Accent","Ngôn ngữ":"Language","Tuổi":"Age","Linh thạch":"Spirit stones","Thần thức":"Divine sense","Ngộ tính":"Insight","Khí vận":"Luck","Thân pháp":"Agility","Căn cốt":"Physique","Đạo tâm":"Dao heart","Tâm ma":"Inner demon","Linh thú":"Spirit pet","Ngự thú":"War beast","Luyện trùng":"Insect swarm","Luyện khôi":"Puppet","Luyện thi":"Corpse","Luyện hồn":"Soul","Mộc":"Wood","Thủy":"Water","Hỏa":"Fire","Thổ":"Earth","Lôi":"Thunder","Băng":"Ice","Âm":"Yin","Vô sắc":"Colorless","1 · Phàm":"1 · Mortal","4 · Chân huyết":"4 · True blood","5 · Thần huyết":"5 · Divine blood","6 · Thánh huyết":"6 · Saint blood","Sơ kỳ":"Early","Trung kỳ":"Middle","Hậu kỳ":"Late","Đỉnh phong":"Peak","Khí huyết (%)":"Health (%)","Pháp lực (%)":"Spell power (%)","Linh lực (%)":"Spirit energy (%)","Thân pháp (%)":"Agility (%)","Ngự lực tốn (%)":"Control cost (%)","{}: hãy nhập từ {} đến {}.":"{}: enter {} to {}.","Không tìm thấy con ngự linh này.":"Spirit beast not found.","Cảnh giới":"Realm","Tầng":"Stage","Tư chất":"Aptitude","Thân thiết":"Bond","Số tu vi nạp":"Cultivation to feed","Số con":"Amount","Ấp / luyện con mới":"Hatch / refine","Loại":"Type","Giống":"Species","Tư chất / huyết mạch":"Aptitude / bloodline","Ấp ngay":"Hatch now","Không có giống nào cho loại này.":"No species for this type.","Đã xong. Xem trong danh sách.":"Done. See the list.","{} · {} · tư chất {}":"{} · {} · aptitude {}","Chưa có con ngự linh nào.":"No spirit beasts yet.","Tên":"Name","Hệ":"Element","Lưu thay đổi":"Save changes","Đã gửi thay đổi.":"Changes saved.","Nạp tu vi":"Feed cultivation","Nạp liệu":"Feed","Chữa lành":"Heal","Đã chữa lành.":"Healed.","Phục chế (sao chép)":"Duplicate","Đã sao chép.":"Duplicated.","Thả":"Release","Bấm lần nữa để thả":"Press again to release","Kim":"Metal","Phong":"Wind","Lam":"Blue","Nam":"Male","nam":"male","Danh sách":"My beasts","Ấp mới":"Hatch new","Thông tin":"Info","Cảnh giới và tư chất":"Realm and aptitude","Sức mạnh (%)":"Power (%)","Tối đa":"Max out","Trong đàn":"Owned","Chưa chọn con nào.":"Select a spirit beast.","Mod chưa nạp đủ. Hãy tải lại trang.":"The mod is not fully loaded. Reload the page.","Con":"Child","Cha":"Father","Mẹ":"Mother","Anh":"Older brother","Chị":"Older sister","Em":"Younger sibling","Bạn":"Friend","Bằng hữu":"Friend","Sư phụ":"Master","Kẻ thù":"Enemy","Quen biết":"Acquaintance","Thiếp":"Concubine","Tri kỷ":"Confidant","Con cái":"Children","Gia đình":"Family","Con trai":"Son","Con gái":"Daughter","Anh trai":"Older brother","Chị gái":"Older sister","Em trai":"Younger brother","Em gái":"Younger sister","Vợ":"Wife","Chồng":"Husband","Ông":"Grandfather","Bà":"Grandmother","Cháu trai":"Grandson","Cháu gái":"Granddaughter","Sư huynh":"Senior brother","Sư tỷ":"Senior sister","Sư đệ":"Junior brother","Sư muội":"Junior sister","Bản nhân":"Self","Người thân":"Family","Cải mệnh":"Fate","Tu luyện":"Cultivation","Nhân mạch":"Network","Tài vật":"Goods","Thêm":"More","Hình nền":"Background","Lấy ảnh của":"Portrait of","Độ rõ":"Visibility","Hoặc chọn ảnh từ máy":"Or pick an image file","Không dùng":"None","Ảnh từ máy":"My image","Màu tự chọn":"Custom colour","Đỏ tươi":"Crimson","Cam":"Orange","Nâu":"Brown","Ngọc":"Jade","Chàm":"Indigo","Hồng":"Pink","Mực":"Ink","Không lưu được ảnh này.":"Could not save this image.","Không đọc được ảnh này.":"Could not read this image.","Kẻ Mặt Nạ":"Masked One","Kẻ Che Mặt Nạ":"The Masked One","Người đi cùng 1":"Companion 1","Người đi cùng 2":"Companion 2","Rủ đi cùng":"Invite them","Không rủ":"Nobody","Khiêu chiến Kẻ Che Mặt Nạ":"Challenge the Masked One","Bại trận có thể mất mạng. Bấm lần nữa":"Defeat can kill. Press again","Kẻ Che Mặt Nạ: Hóa Thần viên mãn, trùm, khí huyết rất dày.":"The Masked One: peak Spirit Transformation boss with very high health.","Đang đi cùng: {}":"Travelling with you: {}","không có ai":"nobody","Ước lượng cơ hội thắng: {}%":"Estimated win chance: {}%","Số lần đã thắng: {}":"Victories: {}","Tỉ lệ hiện tại:":"Current chance:","Chọn người để xem tỉ lệ hiện tại.":"Select people to see their current chance.","đã mất":"deceased","đã ở cảnh giới cao nhất":"at the highest realm","chưa mở đường":"path locked","đã ghim":"pinned","Chỉ rủ được 2 người.":"You can invite only 2.","Người đi đánh trùm phải đủ 18 tuổi.":"Boss fighters must be 18 or older.","Đã rủ {} người đi cùng trong 5 năm.":"{} people will travel with you for 5 years.","Bạn sẽ đi một mình.":"You will go alone.","Đang trong một trận đấu.":"A battle is already running.","Chưa mở được trận. Hãy đóng sự kiện đang mở rồi thử lại.":"Could not start the battle. Close the open event and retry.","Kẻ che mặt nạ tan vỡ thành trăm hình. Bạn nhận 20.000 linh thạch.":"The Masked One shatters. You receive 20,000 spirit stones.","Đường trên Hóa Thần của bạn đã mở.":"Your path above Spirit Transformation is open.","Bạn chưa tới Hóa Thần viên mãn nên đường của bạn chưa mở.":"You are not at peak Spirit Transformation, so your path stays locked.","Mở đường cho: {}.":"Path opened for: {}.","Bạn rút lui. Hắn vẫn còn đó.":"You withdrew. He is still there.","Bạn đã bại trận.":"You were defeated."};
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
