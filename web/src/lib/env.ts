/** Lê variáveis de ambiente obrigatórias com mensagem clara quando faltam. */
export function env(nome: string): string {
  const valor = process.env[nome];
  if (!valor) {
    throw new Error(`Falta a variável de ambiente ${nome} (veja web/.env.example).`);
  }
  return valor;
}
