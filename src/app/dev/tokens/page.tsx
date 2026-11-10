import Image from "next/image";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

// หน้าชั่วคราวสำหรับตรวจ design tokens (ขั้นที่ 1) — จะถูกแทนด้วย Dashboard ในขั้นที่ 5

const swatches = [
  { name: "primary", cls: "bg-brand-navy", hex: "#0E2A47" },
  { name: "secondary", cls: "bg-brand-gold", hex: "#C69B2E" },
  { name: "accent-purple", cls: "bg-brand-purple", hex: "#7E5FD6" },
  { name: "purple tint", cls: "bg-brand-purple-tint", hex: "#F2EDFB" },
  { name: "purple soft", cls: "bg-brand-purple-soft", hex: "#F7F4FC" },
  { name: "bg", cls: "bg-cream", hex: "#FBF7EF" },
  { name: "text", cls: "bg-ink", hex: "#1F2430" },
  { name: "muted", cls: "bg-ink-muted", hex: "#6B7280" },
  { name: "subtle", cls: "bg-ink-subtle", hex: "#8F897A" },
  { name: "border", cls: "bg-border", hex: "#ECE7DC" },
  { name: "input", cls: "bg-input", hex: "#E3DED2" },
  { name: "divider", cls: "bg-divider", hex: "#F1EDE3" },
  { name: "success", cls: "bg-success", hex: "#3B6D11" },
  { name: "danger", cls: "bg-danger", hex: "#A32D2D" },
];

const services = [
  { name: "Dark Fiber", cls: "bg-svc-df" },
  { name: "Submarine", cls: "bg-svc-sub" },
  { name: "OPGW", cls: "bg-svc-opgw" },
  { name: "Wavelength", cls: "bg-svc-wl" },
  { name: "Bandwidth", cls: "bg-svc-bw" },
  { name: "สถานที่", cls: "bg-svc-site" },
  { name: "ท่อร้อยสาย", cls: "bg-svc-duct" },
];

export default function TokensPage() {
  return (
    <main className="hero-bg flex-1">
      <div className="mx-auto max-w-content px-6 py-9 md:px-9">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Image src="/brand/logo.png" alt="Fiber Data" width={56} height={56} className="h-14 w-auto" priority />
            <div>
              <h1 className="text-[38px] font-bold leading-tight text-primary">Design tokens</h1>
              <p className="text-base text-muted-foreground">
                ตรวจสี ฟอนต์ Anuphan และ component พื้นฐานตาม docs/DESIGN.md
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon-lg" aria-label="การแจ้งเตือน" className="relative rounded-full bg-surface">
              <Bell />
              <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-brand-gold" />
            </Button>
            <div
              aria-label="ผู้ใช้งาน"
              className="flex size-11 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground"
            >
              กบ
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Card className="rounded-card shadow-card">
            <CardHeader>
              <CardTitle className="text-primary">สี</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {swatches.map((s) => (
                <div key={s.name} className="overflow-hidden rounded-control border">
                  <div className={`h-12 ${s.cls}`} />
                  <div className="px-3 py-2 text-sm">
                    <div className="font-medium">{s.name}</div>
                    <div className="text-ink-subtle">{s.hex}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-card shadow-card">
            <CardHeader>
              <CardTitle className="text-primary">สีประเภทบริการ</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {services.map((s) => (
                <div key={s.name} className="flex items-center gap-3">
                  <span className={`size-3 rounded-full ${s.cls}`} />
                  <span>{s.name}</span>
                </div>
              ))}
              <div className="pt-2 text-sm text-muted-foreground">สถานะ core</div>
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-primary text-primary-foreground">ใช้งาน</Badge>
                <Badge className="bg-brand-gold text-primary">รอระบุ</Badge>
                <Badge variant="outline" className="bg-divider">ว่าง</Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-card shadow-card transition-shadow hover:shadow-card-hover">
            <CardHeader>
              <CardTitle className="text-primary">ตัวอักษร Anuphan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-[38px] font-bold leading-tight text-primary">ภาพรวม 700</p>
              <p className="text-2xl font-semibold">รายได้ตามประเภทบริการ 600</p>
              <p className="text-lg font-medium">สัญญา บ.2/2569 · Dark Fiber 1.015 km 500</p>
              <p className="text-base">ค่าบริการรายเดือน 94,219.80 บาท ไม่รวม VAT 400</p>
              <p className="text-sm text-muted-foreground">ข้อความรอง (muted) · e-LG, core, Bandwidth</p>
              <p className="text-sm">
                <span className="text-success">+4.2% MoM</span> · <span className="text-danger">−1.1%</span>
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-card shadow-card">
            <CardHeader>
              <CardTitle className="text-primary">Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button size="lg">บันทึก</Button>
                <Button variant="secondary">เน้น</Button>
                <Button variant="outline">ยกเลิก</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost">ดูทั้งหมด</Button>
                <Button variant="destructive">ลบ</Button>
              </div>
              <Input placeholder="ค้นหาสัญญา / บริการ / เขต" className="h-10" />
              <div className="flex gap-2">
                <Badge className="rounded-full">ใช้งาน</Badge>
                <Badge variant="outline" className="rounded-full">หมดอายุ</Badge>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}
