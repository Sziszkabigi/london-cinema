import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "London Cinema",
  description: "Discover films and screenings across London's cinemas.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
