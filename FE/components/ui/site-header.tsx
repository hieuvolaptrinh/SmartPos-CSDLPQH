"use client";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AssistantWidget } from "@/components/assistant/assistant-widget";

export function SiteHeader() {
  return (
    <header className="mb-2 flex h-(--header-height) shrink-0 items-center gap-2 border-b border-border bg-background transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />
        {/* <h1 className="text-base font-semibold text-foreground">SmartPOS</h1> */}
        <div className="ml-auto">
          <AssistantWidget />
        </div>
      </div>
    </header>
  );
}
