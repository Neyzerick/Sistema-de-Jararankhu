import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './estilos-globales.css';
import { ProveedorSesion } from '@/components/proveedor-sesion';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Jararankhu Anticafé',
  description: 'Sistema de Gestión y Control de Tiempo - Jararankhu Anticafé',
};

export default function DisenoRaiz({
  children: contenido,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[#0b1220] text-slate-100" suppressHydrationWarning>
        <ProveedorSesion>{contenido}</ProveedorSesion>
      </body>
    </html>
  );
}
