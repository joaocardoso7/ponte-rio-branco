import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "Caixa da Ponte Rio Branco",
  description:
    "Controle do dinheiro da obra comunitária da ponte de madeira sobre o Rio Branco: o que entrou, o que saiu e o que falta pagar.",
};

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen">
        {children}
        <footer className="mx-auto max-w-3xl px-4 pb-10 pt-4 text-center text-sm text-stone-500">
          Desenvolvido por{" "}
          <a
            href="https://github.com/joaocardoso7"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-rio-700 underline decoration-madeira-300 decoration-2 underline-offset-2"
          >
            João Vitor Cardoso da Silva
          </a>{" "}
          para a comunidade do Rio Branco 🌉
        </footer>
      </body>
    </html>
  );
}
