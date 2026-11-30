import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface ContainerProps extends React.ComponentProps<"div"> {
  children: ReactNode;
  size?: "default" | "wide" | "narrow";
}

const sizeClasses = {
  default: "max-w-6xl",
  wide: "max-w-7xl",
  narrow: "max-w-3xl",
} as const;

export function Container({
  children,
  className,
  size = "default",
  ...props
}: ContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 sm:px-6 lg:px-8",
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
