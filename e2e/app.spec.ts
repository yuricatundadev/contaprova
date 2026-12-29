import { expect, test, type Page } from '@playwright/test'
import { createVault } from '../src/vault/vault'

const DEV = 'http://localhost:5199'
const PASS = 'ladeira azul 42'
const demo = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver demonstração' }).click()
  await expect(page.getByRole('heading', { name: 'Olá, Rafa' })).toBeVisible()
}
/** Cria um cofre como se o login já tivesse acontecido neste aparelho. */
const vault = async (page: Page) => {
  await page.goto(DEV)
  await page.evaluate(async (pass) => {
    const [{ createVault }, { createLocal }] = await Promise.all([import('/src/vault/vault.ts' as string), import('/src/data/local.ts' as string)])
    const local = await createLocal('teste')
    await local.setHeader((await createVault(pass, 1000)).header)
    await local.close()
    localStorage.setItem('contaprova-conta', JSON.stringify({ uid: 'teste', email: 'pessoa@exemplo.com' }))
  }, PASS)
  await page.reload()
}
const unlock = async (page: Page, pass = PASS) => {
  await page.getByLabel('Senha do cofre').fill(pass)
  await page.getByRole('button', { name: 'Abrir', exact: true }).click()
}

for (const [file, amount, date, party] of [
  ['pix-texto.pdf', '1.234,56', '2026-03-05', 'João da Silva Exemplo'],
  ['pix-digitalizado.pdf', '1.234,56', '2026-03-05', 'João da Silva Exemplo'],
  ['nota.png', '120,00', '2026-03-10', 'POSTO EXEMPLO LTDA'],
] as const) {
  test(`lê ${file} no aparelho, sem falar com terceiros`, async ({ page }) => {
    const outside: string[] = []
    page.on('request', (r) => { if (!/^(blob:|data:|http:\/\/localhost:4173)/.test(r.url())) outside.push(r.url()) })
    const blocked: string[] = []
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()) })
    await demo(page)
    await page.goto('/#/novo')
    await page.getByTestId('arquivo').setInputFiles(`tests/fixtures/${file}`)
    await expect(page.getByLabel('Valor', { exact: true })).toHaveValue(amount, { timeout: 30_000 })
    await expect(page.getByLabel('Data', { exact: true })).toHaveValue(date)
    await expect(page.getByLabel('Para quem')).toHaveValue(party)
    expect(outside).toEqual([])
    expect(blocked).toEqual([])
  })
}

test('guarda, encontra, compartilha e exclui um comprovante', async ({ page }) => {
  await vault(page)
  await unlock(page, 'senha errada')
  await expect(page.getByText('Senha incorreta')).toBeVisible()
  await unlock(page)
  await page.getByRole('link', { name: 'Adicionar comprovante' }).click()
  await page.getByTestId('arquivo').setInputFiles('tests/fixtures/pix-texto.pdf')
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.234,56')
  await page.getByLabel('Referência').fill('Aluguel, semana 12')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('img', { name: /pix-texto/ })).toBeVisible()
  await page.reload()
  await unlock(page)
  await page.goto(`${DEV}/#/buscar`)
  await page.getByRole('searchbox').fill('aluguel marco')
  await page.getByRole('link', { name: /João da Silva/ }).click()
  await page.evaluate(() => { navigator.canShare = () => false })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Compartilhar comprovante' }).click()
  expect((await download).suggestedFilename()).toBe('pix-texto.pdf')
  await page.getByRole('button', { name: 'Excluir registro' }).click()
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  await expect(page.getByText('Ainda não há registros')).toBeVisible()
})
test('avisa sobre comprovante repetido', async ({ page }) => {
  await vault(page)
  await unlock(page)
  for (const again of [false, true]) {
    await page.goto(`${DEV}/#/novo`)
    await page.getByTestId('arquivo').setInputFiles('tests/fixtures/pix-texto.pdf')
    await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.234,56')
    if (again) await expect(page.getByText('Parece repetido')).toBeVisible()
    else await page.getByRole('button', { name: 'Salvar' }).click()
    if (!again) await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  }
})
test('carro alugado gera conta e o pagamento a encerra', async ({ page }) => {
  await vault(page)
  await unlock(page)
  await page.goto(`${DEV}/#/carro/novo`)
  await page.getByLabel('Nome ou modelo').fill('Onix')
  await page.getByRole('button', { name: 'Salvar carro' }).click()
  await expect(page.getByText('Informe o valor da semana.')).toBeVisible()
  await page.getByLabel('Valor por semana').fill('1.000')
  await page.getByRole('button', { name: 'Salvar carro' }).click()
  await expect(page.getByRole('heading', { name: 'Trabalho' })).toBeVisible()
  await page.getByRole('link', { name: 'Início' }).click()
  const pay = page.getByRole('link', { name: 'Registrar pagamento' })
  await expect(pay.first()).toBeVisible()
  const before = await pay.count()
  expect(before).toBeGreaterThan(0)
  await pay.first().click()
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.000,00')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Início' }).click()
  await expect(pay).toHaveCount(before - 1)
})
test('arquivo recebido do banco espera o cofre abrir e só some depois de salvo', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  const share = () => page.evaluate(() => {
    const form = Object.assign(document.createElement('form'), { method: 'POST', action: '/receber', enctype: 'multipart/form-data' })
    const input = Object.assign(document.createElement('input'), { type: 'file', name: 'files' })
    const list = new DataTransfer()
    list.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'do-banco.png', { type: 'image/png' }))
    input.files = list.files
    form.append(input)
    document.body.append(form)
    form.submit()
  })
  await share()
  await page.waitForURL(/recebido=falhou/)

  // Um cofre já existente neste aparelho, gravado como o app grava.
  const { header } = await createVault(PASS, 1000)
  await page.evaluate((h) => new Promise<void>((ok, fail) => {
    localStorage.setItem('contaprova-conta', JSON.stringify({ uid: 'teste', email: 'pessoa@exemplo.com' }))
    const open = indexedDB.open('contaprova-teste', 1)
    open.onupgradeneeded = () => {
      open.result.createObjectStore('meta')
      open.result.createObjectStore('records', { keyPath: 'id' })
      open.result.createObjectStore('files', { keyPath: 'id' }).createIndex('synced', 'synced')
    }
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const t = open.result.transaction('meta', 'readwrite')
      t.objectStore('meta').put(h, 'header')
      t.oncomplete = () => { open.result.close(); ok() }
    }
  }), header)
  await page.goto('/#/')
  await page.reload()
  await unlock(page)
  await expect(page.getByText('Guarde seu primeiro comprovante')).toBeVisible()
  await share()
  await page.waitForURL(/recebido=1/)
  await unlock(page)
  await expect(page.getByRole('button', { name: 'Remover do-banco.png' })).toBeVisible()
  await page.goto('/#/')
  await expect(page.getByText('esperando conferência')).toBeVisible()
  await page.getByRole('link', { name: 'Conferir agora' }).click()
  await page.getByLabel('Valor', { exact: true }).fill('80')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  await page.goto('/#/')
  await expect(page.getByText('esperando conferência')).toHaveCount(0)
})
test('abre sem internet depois da primeira visita', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toEqual([])
  await page.reload()
  await context.setOffline(true)
  await demo(page)
  await page.goto('/#/relatorios')
  await expect(page.getByRole('heading', { name: 'Para onde foi' })).toBeVisible()
})
for (const width of [360, 1280]) {
  test(`nenhuma tela passa da largura de ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await demo(page)
    for (const path of ['', 'buscar', 'novo', 'novo?categoria=combustivel', 'relatorios', 'trabalho', 'carro/demo-carro', 'quanto', 'rotina', 'conta-fixa/nova', 'mais', 'privacidade', 'termos', 'painel']) {
      await page.goto(`/#/${path}`)
      await page.waitForTimeout(150)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0)
    }
    expect(errors).toEqual([])
  })
}
test('relatório: tocar em uma categoria mostra os registros dela', async ({ page }) => {
  await demo(page)
  await page.goto('/#/relatorios')
  await page.getByRole('radio', { name: 'Trimestre' }).check({ force: true })
  await page.getByRole('button', { name: /^Combustível/ }).click()
  await expect(page.getByRole('heading', { name: 'Registros de Combustível' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Onde economizar' })).toBeVisible()
})

const openVault = async (page: Page) => {
  await vault(page)
  await unlock(page)
  await expect(page.getByText('Guarde seu primeiro comprovante')).toBeVisible()
}
test('dois comprovantes recebidos viram dois registros', async ({ page }) => {
  await openVault(page)
  await page.evaluate(async () => {
    const { receiveShared } = await import('/src/share/inbox.ts' as string)
    const png = (name: string) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' })
    await receiveShared([png('primeiro.png'), png('segundo.png')])
  })
  await page.goto(`${DEV}/#/novo?recebido=1`)
  await expect(page.getByRole('button', { name: 'Remover primeiro.png' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remover segundo.png' })).toHaveCount(0)
  await page.getByLabel('Valor', { exact: true }).fill('10')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('button', { name: 'Remover segundo.png' })).toBeVisible()
  await page.getByRole('button', { name: 'Remover segundo.png' }).click()
  await page.getByLabel('Valor', { exact: true }).fill('20')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  await page.goto(`${DEV}/#/`)
  await expect(page.getByText('um comprovante recebido')).toBeVisible()
})
test('o que foi digitado durante a leitura não é trocado', async ({ page }) => {
  await openVault(page)
  await page.goto(`${DEV}/#/novo`)
  await page.getByTestId('arquivo').setInputFiles('tests/fixtures/nota.png')
  await expect(page.getByText('Lendo o comprovante')).toBeVisible()
  await page.getByLabel('Valor', { exact: true }).fill('73,90')
  await page.getByLabel('Data', { exact: true }).fill('2026-02-09')
  await expect(page.getByLabel('Para quem')).toHaveValue('POSTO EXEMPLO LTDA', { timeout: 30_000 })
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('73,90')
  await expect(page.getByLabel('Data', { exact: true })).toHaveValue('2026-02-09')
})
test('registro não terminado pode ser retomado, mesmo depois de fechar o cofre', async ({ page }) => {
  await openVault(page)
  await page.goto(`${DEV}/#/novo`)
  await page.getByTestId('arquivo').setInputFiles('tests/fixtures/pix-texto.pdf')
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.234,56')
  await page.getByLabel('Referência').fill('metade do caminho')
  await page.getByRole('link', { name: 'Início' }).click()
  await expect(page.getByText('registro não terminado')).toBeVisible()
  await page.reload()
  await unlock(page)
  await page.getByRole('link', { name: 'Continuar' }).click()
  await expect(page.getByLabel('Referência')).toHaveValue('metade do caminho')
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.234,56')
  await expect(page.getByRole('button', { name: 'Remover pix-texto.pdf' })).toBeVisible()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('img', { name: /pix-texto/ })).toBeVisible()
  await page.getByRole('link', { name: 'Início' }).click()
  await expect(page.getByText('registro não terminado')).toHaveCount(0)
})
test('litros com ponto e edição sem mudanças mantêm os números', async ({ page }) => {
  await openVault(page)
  await page.goto(`${DEV}/#/novo?categoria=combustivel`)
  await page.getByLabel('Valor', { exact: true }).fill('200')
  await page.getByLabel('Litros').fill('35.5')
  await page.getByLabel('Quilometragem do painel').fill('45230,5')
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('35,5 litros de gasolina, 45.230,5 km')).toBeVisible()
    if (!i) await page.getByRole('link', { name: 'Editar' }).click()
  }
})
test('aluguel registrado pelo botão Adicionar também encerra a conta', async ({ page }) => {
  await openVault(page)
  await page.goto(`${DEV}/#/carro/novo`)
  await page.getByLabel('Nome ou modelo').fill('Onix')
  await page.getByLabel('Valor por semana').fill('1.000')
  await page.getByRole('button', { name: 'Salvar carro' }).click()
  await expect(page.getByRole('heading', { name: 'Trabalho' })).toBeVisible()
  await page.goto(`${DEV}/#/`)
  await expect(page.getByRole('link', { name: 'Registrar pagamento' })).toHaveCount(1)
  await page.goto(`${DEV}/#/novo`)
  await page.getByLabel('Valor', { exact: true }).fill('1.000')
  await page.getByLabel('Categoria').selectOption('aluguel-carro')
  await expect(page.getByLabel('Este pagamento encerra')).not.toHaveValue('')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Início' }).click()
  await expect(page.getByRole('link', { name: 'Registrar pagamento' })).toHaveCount(0)
})

test('contas fixas e rotina viram o mínimo por km, e a corrida é avaliada', async ({ page }) => {
  await openVault(page)
  await page.getByRole('link', { name: /Quanto você precisa ganhar/ }).click()
  await page.getByRole('link', { name: 'Adicionar conta fixa' }).click()
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await expect(page.getByText('Dê um nome')).toBeVisible()
  await page.getByLabel('Nome').fill('Aluguel de casa')
  await page.getByLabel('Valor por mês').fill('1.800,00')
  await page.getByLabel('Dia do vencimento').fill(String(new Date().getDate()))
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await page.getByRole('link', { name: 'Informar minha rotina' }).click()
  for (const [label, value] of [['Dias de trabalho por semana', '6'], ['Horas por dia', '10'], ['Gastos variáveis por mês', '900'], ['Km rodados por dia', '200'], ['Valor médio de uma corrida', '14'], ['Preço do litro', '6'], ['Km por litro do carro', '12']] as const) await page.getByLabel(label).fill(value)
  await page.getByRole('button', { name: 'Salvar rotina' }).click()
  // 1.800 + 900 + 2.600 de combustível = 5.300 por mês, em 26 dias e 5.200 km.
  await expect(page.getByText(/^R\$\s1,46$/)).toBeVisible()
  await expect(page.getByText(/^R\$\s203,85$/)).toBeVisible()
  await expect(page.getByText(/^R\$\s63\.600,00$/)).toBeVisible()
  await page.getByLabel('Valor da corrida').fill('10')
  await page.getByLabel('Km com passageiro').fill('10')
  await expect(page.getByText('Paga o carro, mas não todas as suas contas')).toBeVisible()
  await page.getByLabel('Valor da corrida').fill('15')
  await expect(page.getByText('Vale a pena', { exact: true })).toBeVisible()
  // Pagar a conta fixa tira da lista e não vira gasto variável.
  await page.goto(`${DEV}/#/`)
  await page.getByRole('link', { name: 'Registrar pagamento' }).click()
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('1.800,00')
  await expect(page.getByRole('radio', { name: 'Pessoal' })).toBeChecked()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Gasto', exact: true })).toBeVisible()
  await page.goto(`${DEV}/#/`)
  await expect(page.getByText(/para a meta de hoje/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Registrar pagamento' })).toHaveCount(0)
})
test('quem não dirige vê o custo da semana e não vê corrida', async ({ page }) => {
  await demo(page)
  await page.goto('/#/mais')
  await page.getByRole('checkbox', { name: 'Trabalho com carro' }).uncheck()
  await page.getByRole('button', { name: /Salvar/ }).first().click()
  await page.goto('/#/')
  await page.getByRole('link', { name: /Sua semana custa/ }).click()
  await expect(page.getByText('por dia de trabalho')).toBeVisible()
  await expect(page.getByText('Vale a pena?')).toHaveCount(0)
})
