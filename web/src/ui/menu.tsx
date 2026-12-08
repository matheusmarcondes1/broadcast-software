import * as React from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

/* O dropdown-menu do ObsidianUI, em vidro Cortex. */
export const Menu = Dropdown.Root;
export const MenuTrigger = Dropdown.Trigger;
export const MenuGroup = Dropdown.Group;

export function MenuContent({ className, sideOffset = 8, ...props }: React.ComponentProps<typeof Dropdown.Content>) {
  return (
    <Dropdown.Portal>
      <Dropdown.Content
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn("menu vidro z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-56 overflow-y-auto rounded-md p-1.5 text-ink outline-none", className)}
        {...props}
      />
    </Dropdown.Portal>
  );
}

export function MenuItem({ className, ...props }: React.ComponentProps<typeof Dropdown.Item>) {
  return (
    <Dropdown.Item
      className={cn(
        "relative flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2.5 py-1.5 text-sm outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-veil-2 [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-nevoa",
        className,
      )}
      {...props}
    />
  );
}

export function MenuLabel({ className, ...props }: React.ComponentProps<typeof Dropdown.Label>) {
  return <Dropdown.Label className={cn("px-2.5 pt-2 pb-1 text-xs text-nevoa", className)} {...props} />;
}

export function MenuSeparator({ className, ...props }: React.ComponentProps<typeof Dropdown.Separator>) {
  return <Dropdown.Separator className={cn("my-1.5 h-px bg-line", className)} {...props} />;
}
