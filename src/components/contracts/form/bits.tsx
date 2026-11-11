import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";

export const smallInput = cn(inputCls, "h-10 text-sm");

/** props ของช่องกรอกที่ผูก error ตาม path */
export function fp(path: string, errors: Record<string, string>) {
  const err = errors[path];
  return { id: path, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${path}-error` : undefined };
}
