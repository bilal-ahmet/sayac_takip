import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  // latin-ext: Türkçe karakterler (ğ, ş, ı, İ …)
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Sayaç Takip",
  description: "IoT sayaç verilerini gerçek zamanlı izleyen dashboard",
};

// Kayıtlı tema tercihini boyamadan önce uygula (yanıp sönme olmasın). Varsayılan
// aydınlık: tercih yoksa dokunulmaz. ThemeToggle aynı anahtarı yazar.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      data-theme="light"
      suppressHydrationWarning
      className={`${inter.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
