'use client';
import Image from 'next/image';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import titulo from '../public/img/jararankhu-titulo.png';

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (user) {
        router.replace('/dashboard');
      } else {
        router.replace('/login');
      }
    }
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#1C2627]">
      <div className="text-center">
        <div className="animate-bounce mb-3">
          <Image src={titulo} alt="Jararankhu" priority className="mx-auto mb-6 h-auto w-full max-w-[16rem]" />
        </div>
        <p className="text-stone-200 font-semibold">Cargando Jararankhu Anticafé...</p>
      </div>
    </div>
  );
}
