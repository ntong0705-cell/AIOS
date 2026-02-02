import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AIOS",
  description: "AI Operating System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fontsapi.zeoseven.com/442/main/result.css"
          rel="preload"
          as="style"
          crossOrigin=""
        />
        <link
          rel="stylesheet"
          href="https://fontsapi.zeoseven.com/442/main/result.css"
          crossOrigin=""
        />
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
