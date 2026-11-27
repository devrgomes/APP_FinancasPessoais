import { CADASTROS_VAZIOS, type Cadastros, type Evento } from '../dominio/tipos'
import type { RepositorioFinanceiro } from '../repositorios/tipos'

const NOME_BANCO = 'financas-pessoais'
const VERSAO = 1
const LOJA_EVENTOS = 'eventos'
const LOJA_CADASTROS = 'cadastros'
const CHAVE_CADASTROS = 'principal'

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME_BANCO, VERSAO)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(LOJA_EVENTOS)) db.createObjectStore(LOJA_EVENTOS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(LOJA_CADASTROS)) db.createObjectStore(LOJA_CADASTROS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function requisicao<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function concluida(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/**
 * Adaptador IndexedDB para o protótipo (armazenamento local no navegador).
 * Para o backend futuro, basta outro adaptador que implemente RepositorioFinanceiro.
 */
export function criarRepositorioIndexedDB(): RepositorioFinanceiro {
  let banco: Promise<IDBDatabase> | undefined
  const obterBanco = () => (banco ??= abrirBanco())

  return {
    async carregar() {
      const db = await obterBanco()
      const tx = db.transaction([LOJA_EVENTOS, LOJA_CADASTROS], 'readonly')
      const eventos: Evento[] = await requisicao(tx.objectStore(LOJA_EVENTOS).getAll())
      const cadastros: Cadastros | undefined = await requisicao(tx.objectStore(LOJA_CADASTROS).get(CHAVE_CADASTROS))
      return { cadastros: cadastros ?? CADASTROS_VAZIOS, eventos }
    },

    async adicionarEvento(evento) {
      const db = await obterBanco()
      const tx = db.transaction(LOJA_EVENTOS, 'readwrite')
      tx.objectStore(LOJA_EVENTOS).add(evento)
      await concluida(tx)
    },

    async adicionarEventos(novos) {
      const db = await obterBanco()
      const tx = db.transaction(LOJA_EVENTOS, 'readwrite')
      const loja = tx.objectStore(LOJA_EVENTOS)
      for (const e of novos) loja.add(e)
      // uma única transação: se qualquer inserção falhar, nada é gravado
      await concluida(tx)
    },

    async salvarCadastros(cadastros) {
      const db = await obterBanco()
      const tx = db.transaction(LOJA_CADASTROS, 'readwrite')
      tx.objectStore(LOJA_CADASTROS).put(cadastros, CHAVE_CADASTROS)
      await concluida(tx)
    },

    async limparTudo() {
      const db = await obterBanco()
      const tx = db.transaction([LOJA_EVENTOS, LOJA_CADASTROS], 'readwrite')
      tx.objectStore(LOJA_EVENTOS).clear()
      tx.objectStore(LOJA_CADASTROS).clear()
      await concluida(tx)
    },
  }
}
