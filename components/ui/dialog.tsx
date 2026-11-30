"use client"

import { Dialog as DialogPrimitive } from "radix-ui"
import * as React from "react"

import { DashboardCardIllustration } from "@/components/finance/dashboard-card-illustration"
import { Button } from "@/components/ui/button"
import type { DialogFooterProps, DialogHeaderProps, DialogTitleProps } from "@/lib/interfaces/design-system"
import { cn } from "@/lib/utils"
import { XIcon } from "lucide-react"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-overlay/45 duration-150 supports-backdrop-filter:backdrop-blur-sm data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 max-h-[calc(100dvh-2rem)] overflow-y-auto gap-5 rounded-[20px] border border-border bg-card p-6 text-sm text-content-strong shadow-elevation duration-150 outline-none sm:max-w-md data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close data-slot="dialog-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-4 right-4 z-10 rounded-full bg-muted text-content hover:bg-surface-elevated"
              size="icon-sm"
            >
              <XIcon
              />
              <span className="sr-only">Fechar</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({
  className,
  illustration,
  eyebrow,
  children,
  ...props
}: DialogHeaderProps) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "relative -mx-6 -mt-6 flex min-h-[104px] flex-col justify-center gap-1.5 border-b border-border px-6 pt-7 pb-5 pr-14 before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-hero",
        illustration && "pr-28 sm:pr-36",
        className
      )}
      {...props}
    >
      {illustration ? (
        <DashboardCardIllustration
          src={illustration}
          className="top-1/2 right-14 size-12 -translate-y-1/2 sm:size-[68px]"
        />
      ) : null}
      {eyebrow ? (
        <p className="text-[10px] font-bold tracking-wider text-content uppercase">
          {eyebrow}
        </p>
      ) : null}
      {children}
    </div>
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  cancelLabel,
  children,
  ...props
}: DialogFooterProps) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-col-reverse gap-2 border-t border-border bg-card px-6 py-4 sm:flex-row sm:justify-end [[data-slot=dialog-header]+&]:-mt-5 [[data-slot=dialog-header]+&]:border-t-0",
        className
      )}
      {...props}
    >
      {cancelLabel ? (
        <DialogPrimitive.Close asChild>
          <Button type="button" variant="secondary">{cancelLabel}</Button>
        </DialogPrimitive.Close>
      ) : null}
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button type="button" variant="secondary">Fechar</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  dot = true,
  children,
  ...props
}: DialogTitleProps) {
  const endsInPunctuation = typeof children === "string" && /[.!?]$/.test(children)
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-xl leading-[27px] font-semibold tracking-[-0.4px] text-content-strong", className)}
      {...props}
    >
      {children}
      {dot && !endsInPunctuation ? <span aria-hidden="true" className="text-brand">.</span> : null}
    </DialogPrimitive.Title>
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-[13px] leading-5 text-content *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-content-strong",
        className
      )}
      {...props}
    />
  )
}

export {
Dialog,
DialogClose,
DialogContent,
DialogDescription,
DialogFooter,
DialogHeader,
DialogOverlay,
DialogPortal,
DialogTitle,
DialogTrigger
}
