"use client";

import { ChevronDown, FileDown, Printer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const FORMATS = [
  { value: "pdf", label: "PDF (.pdf)" },
  { value: "docx", label: "Word (.docx)" },
] as const;

export function FileMenu({ href, label, icon }: { href: string; label: string; icon: "download" | "print" }) {
  const Icon = icon === "print" ? Printer : FileDown;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={buttonVariants({ variant: "outline", size: "lg" })}>
        <Icon aria-hidden="true" /> {label} <ChevronDown className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[200px] rounded-xl p-1.5 shadow-menu ring-border">
        {FORMATS.map((f) => (
          <DropdownMenuItem key={f.value} render={<a href={`${href}${href.includes("?") ? "&" : "?"}format=${f.value}`} />} className="rounded-lg px-3 py-2.5 text-sm">
            {f.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
