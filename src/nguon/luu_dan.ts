// LUU_DAN.TS - Lưu dần phiên đang ghi xuống ổ đĩa của trình duyệt (IndexedDB), cứ 5 giây một lần.
// Laptop sập nguồn, lỡ đóng tab hay trình duyệt treo thì mở lại web vẫn lấy được phần đã ghi, mất nhiều nhất 5 giây cuối.

export interface PhanMoi { dong: string[]; khung: string[] }
const TEN = 'tay_may_dang_ghi';

const xong = (t: IDBTransaction): Promise<void> => new Promise((ok, hong) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => hong(t.error); });
const lay = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, hong) => { r.onsuccess = () => ok(r.result); r.onerror = () => hong(r.error); });

export class LuuDan<T> {
  private mo: Promise<IDBDatabase> | null = null;
  private hang: Promise<unknown> = Promise.resolve();      // làm lần lượt, không để hai lần ghi chồng nhau
  loi = false;                                              // không lưu được (chế độ ẩn danh, hết chỗ)

  private db(): Promise<IDBDatabase> {
    return (this.mo ??= new Promise((ok, hong) => {
      const r = indexedDB.open(TEN, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('tom'); r.result.createObjectStore('manh', { autoIncrement: true }); };
      r.onsuccess = () => ok(r.result); r.onerror = () => hong(r.error);
    }));
  }
  private lam(f: (d: IDBDatabase) => Promise<void>): Promise<void> {
    const p = this.hang.then(async () => { try { await f(await this.db()); this.loi = false; } catch { this.loi = true; } }); this.hang = p; return p;
  }
  /** Bắt đầu phiên mới: xóa phần của phiên trước. */
  batDau(tom: T): Promise<void> { return this.lam(async (d) => { const t = d.transaction(['tom', 'manh'], 'readwrite'); t.objectStore('manh').clear(); t.objectStore('tom').put(tom, 'dang'); await xong(t); }); }
  /** Thêm phần vừa ghi. Tóm tắt và phần mới được cất cùng một lúc, nên không bao giờ lệch nhau. */
  them(tom: T, m: PhanMoi): Promise<void> { return this.lam(async (d) => { const t = d.transaction(['tom', 'manh'], 'readwrite', { durability: 'strict' }); t.objectStore('manh').add(m); t.objectStore('tom').put(tom, 'dang'); await xong(t); }); }
  xoa(): Promise<void> { return this.lam(async (d) => { const t = d.transaction(['tom', 'manh'], 'readwrite'); t.objectStore('manh').clear(); t.objectStore('tom').clear(); await xong(t); }); }
  /** Phiên còn sót lại từ lần trước. Không có thì null. */
  async doc(): Promise<{ tom: T; dong: string[]; khung: string[] } | null> {
    try {
      const t = (await this.db()).transaction(['tom', 'manh']), tom = await lay(t.objectStore('tom').get('dang') as IDBRequest<T | undefined>); if (!tom) return null;
      const ds = await lay(t.objectStore('manh').getAll() as IDBRequest<PhanMoi[]>);
      return { tom, dong: ds.flatMap((m) => m.dong), khung: ds.flatMap((m) => m.khung) };
    } catch { return null; }
  }
}
