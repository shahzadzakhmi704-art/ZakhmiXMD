import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Shahzad MD — Shahzad Zakhmi 007 Dashboard",
  description: "Official Dashboard & Command Tutorial Portal",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr">
      <body
        style={{
          margin: 0,
          backgroundColor: "#090612",
          color: "#f5efff",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {children}
      </body>
    </html>
  );
}
