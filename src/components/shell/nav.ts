/** เมนูหลัก — ลำดับและไอคอนตามต้นแบบ design/dashboard-prototype.dc.html (DESIGN.md: Layout) */
export type NavItem = {
  href: string;
  label: string;
  /** SVG path (viewBox 0 0 24 24, stroke) จากต้นแบบ */
  icon: string;
  description: string;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "ภาพรวม",
    items: [
      {
        href: "/",
        label: "Dashboard",
        icon: "M3.5 3.5h7v8h-7zM13.5 3.5h7v5h-7zM13.5 11.5h7v9h-7zM3.5 14.5h7v6h-7z",
        description: "ภาพรวมสัญญา รายได้ และการใช้งานโครงข่ายทั้งหมด",
      },
    ],
  },
  {
    label: "ข้อมูลธุรกิจ",
    items: [
      {
        href: "/customers",
        label: "บริษัท",
        icon: "M9 4.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M17 6.4a2.6 2.6 0 1 0 0 5.2M15.5 14.2c2.6.3 4.5 2.2 4.5 5.3",
        description: "ข้อมูลบริษัท ผู้ประสานงาน และสัญญาที่เกี่ยวข้อง",
      },
      {
        href: "/connections",
        label: "ใบยืนยันการเชื่อมต่อ",
        icon: "M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-.8.8M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l.8-.8",
        description: "กดส. ตรวจสอบหน้างานร่วมกับบริษัท แล้วส่งให้ กบท. จัดทำใบเสนอต่อ",
      },
      {
        href: "/quotations",
        label: "ใบเสนอค่าบริการ",
        icon: "M7 3h10v18l-2.5-1.8L12 21l-2.5-1.8L7 21zM10 8h4M10 11.5h4M10 15h2",
        description: "รายละเอียดค่าบริการที่เสนอบริษัทก่อนทำสัญญา — ออกเอกสาร Word / PDF และแปลงเป็นสัญญา",
      },
      {
        href: "/contracts",
        label: "สัญญา",
        icon: "M7 3h7l4 4v14H7zM14 3v4h4M10 13h5M10 16.5h5",
        description: "สัญญา การแก้ไขเพิ่มเติม และตารางค่าบริการรายเดือน",
      },
    ],
  },
  {
    label: "บริการ",
    items: [
      {
        href: "/fiber",
        label: "Fiber optic",
        icon: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7.6h.01M16 10.4h.01M14.5 15.3h.01M9.5 15.3h.01M8 10.4h.01M12 12h.01",
        description: "เส้นทาง Fiber / Submarine และสถานะการใช้งานระดับ core",
      },
      {
        href: "/bandwidth",
        label: "Bandwidth",
        icon: "M3 12h4l2-6 4 12 2-6h6",
        description: "อุปกรณ์ Router / Access Switch และการใช้งาน port ของเส้นทาง Bandwidth",
      },
      {
        href: "/sites",
        label: "สถานที่",
        icon: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 7.1a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8",
        description: "พื้นที่ติดตั้งอุปกรณ์ในสถานีไฟฟ้า: ตู้และอุปกรณ์",
      },
      {
        href: "/ducts",
        label: "ท่อร้อยสาย",
        icon: "M7.5 8h9a4 4 0 0 1 0 8h-9a4 4 0 0 1 0-8M8 12h.01M16 12h.01",
        description: "เส้นทางท่อ ท่อใหญ่ และการจองท่อย่อย",
      },
    ],
  },
  {
    label: "ระบบ",
    items: [
      {
        href: "/documents",
        label: "เอกสาร",
        icon: "M6 3h9l3 3v15H6zM9 11h6M9 14.5h6M9 18h4",
        description: "เอกสารที่เกี่ยวข้องกับการทำงาน ดาวน์โหลดได้ทุกคน",
      },
      {
        href: "/users",
        label: "ผู้ใช้งาน",
        icon: "M12 4.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4M5 20.5c0-3.6 3-6 7-6s7 2.4 7 6",
        description: "ผู้ใช้งานและสิทธิ์ (กบท. / กบข.–กดส. / ผู้บริหาร)",
      },
    ],
  },
];

export const NAV_ITEMS = NAV.flatMap((g) => g.items);

export function navItem(href: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`ไม่มีเมนู ${href}`);
  return item;
}

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
