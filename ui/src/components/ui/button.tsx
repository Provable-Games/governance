import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-colors duration-fast ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:pointer-events-none disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Gold: the one primary action on a surface.
        default:
          "bg-gold text-on-accent hover:bg-gold-muted disabled:bg-raised disabled:text-fg-3 disabled:border disabled:border-dashed disabled:border-line-strong",
        secondary:
          "border border-line-strong bg-transparent text-fg hover:bg-raised hover:border-fg-3 disabled:text-fg-3 disabled:border-dashed",
        outline:
          "border border-line-strong bg-transparent text-fg hover:bg-raised hover:border-fg-3 disabled:text-fg-3 disabled:border-dashed",
        ghost: "text-fg-2 hover:bg-raised hover:text-fg disabled:text-fg-3",
        destructive:
          "bg-against text-on-accent hover:bg-against/85 disabled:bg-raised disabled:text-fg-3",
        link: "h-auto px-0 text-gold underline-offset-4 hover:underline",
        // Vote choices (filled, used for the final "Sign vote" step).
        for: "bg-for text-on-accent hover:bg-for/85",
        against: "bg-against text-on-accent hover:bg-against/85",
        abstain: "bg-abstain text-on-accent hover:bg-abstain/85",
      },
      size: {
        sm: "h-9 px-3 text-body-sm",
        default: "h-11 px-4 text-body-sm",
        lg: "h-[52px] px-6 text-body",
        icon: "h-11 w-11",
        "icon-sm": "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

// eslint-disable-next-line react-refresh/only-export-components -- shadcn convention: other shadcn components import buttonVariants from here
export { Button, buttonVariants }
