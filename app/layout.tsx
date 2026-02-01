import type { Metadata } from "next";
import "./globals.css";
import { APP_METADATA } from "@/lib/data/metadata";

export const metadata: Metadata = {
  title: APP_METADATA.title,
  description: APP_METADATA.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={APP_METADATA.defaultLanguage}>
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
