import { Toaster as Sonner, toast } from "sonner";

/* O sonner do ObsidianUI, no vidro da marca. */
export function Toaster({ position = "top-center" }: { position?: "top-center" | "bottom-right" }) {
  return (
    <Sonner
      position={position}
      theme="dark"
      offset={{ top: "calc(var(--safe-t) + 56px)" }}
      mobileOffset={{ top: "calc(var(--safe-t) + 56px)" }}
      visibleToasts={3}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "vidro flex w-[min(92vw,380px)] items-start gap-3 rounded-md px-4 py-3 text-sm text-ink",
          title: "font-medium leading-snug",
          description: "text-nevoa",
          icon: "mt-0.5",
          error: "shadow-[inset_0_0_0_1px_var(--nd-bad)]",
          success: "",
        },
      }}
    />
  );
}

export function aviso(text: string, kind: string) {
  if (kind === "erro") toast.error(text);
  else if (kind === "ok") toast.success(text);
  else toast(text);
}
