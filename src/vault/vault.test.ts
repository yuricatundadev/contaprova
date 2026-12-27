import { changePassword, createVault, passwordProblem, unlock, sealForInbox } from './vault'

const PASS = 'ladeira azul 42'
const bytes = (s: string) => new TextEncoder().encode(s)
const text = (b: Uint8Array) => new TextDecoder().decode(b)
const made = createVault(PASS, 1000)

test('abre com a senha e com o código', async () => {
  const { header, vault, recoveryCode } = await made
  const sealed = await vault.encrypt(bytes('Pix 80'), 'r1')
  for (const secret of [{ password: PASS }, { recoveryCode }, { recoveryCode: recoveryCode.toLowerCase().replaceAll('-', ' ') }])
    expect(text(await (await unlock(header, secret)).decrypt(sealed, 'r1'))).toBe('Pix 80')
})
test('senha errada', async () => {
  await expect(unlock((await made).header, { password: 'errada errada' })).rejects.toMatchObject({ code: 'wrong-secret' })
})
test('cabeçalho não contém senha, código nem chave', async () => {
  const { header, recoveryCode } = await made
  expect(JSON.stringify(header)).not.toContain(PASS)
  expect(JSON.stringify(header)).not.toContain(recoveryCode)
})
test('conteúdo adulterado ou trocado de lugar é recusado', async () => {
  const { vault } = await made
  const sealed = await vault.encrypt(bytes('x'), 'r1')
  await expect(vault.decrypt(sealed, 'r2')).rejects.toMatchObject({ code: 'corrupted' })
  sealed[sealed.length - 1]! ^= 1
  await expect(vault.decrypt(sealed, 'r1')).rejects.toMatchObject({ code: 'corrupted' })
})
test('duas gravações iguais geram conteúdos diferentes', async () => {
  const { vault } = await made
  expect(await vault.encrypt(bytes('x'), 'a')).not.toEqual(await vault.encrypt(bytes('x'), 'a'))
})
test('troca de senha mantém os dados e aumenta a revisão', async () => {
  const { header, vault, recoveryCode } = await made
  const sealed = await vault.encrypt(bytes('ok'), 'r')
  const next = await changePassword(header, { recoveryCode }, 'outra senha boa 7')
  expect(next.rev).toBe(header.rev + 1)
  await expect(unlock(next, { password: PASS })).rejects.toBeTruthy()
  expect(text(await (await unlock(next, { password: 'outra senha boa 7' })).decrypt(sealed, 'r'))).toBe('ok')
  await expect(unlock(next, { recoveryCode })).resolves.toBeTruthy()
})
test('arquivo recebido com o cofre fechado só abre com o cofre', async () => {
  const { header, vault } = await made
  const sealed = await sealForInbox(header, bytes('comprovante'))
  expect(text(sealed)).not.toContain('comprovante')
  expect(text(await vault.openInbox(sealed))).toBe('comprovante')
})
test('padrão usa ao menos 600 mil repetições', async () => {
  expect((await createVault(PASS)).header.iterations).toBeGreaterThanOrEqual(600_000)
})
test('regras da senha', () => {
  expect(passwordProblem('curta')).toBe('short')
  expect(passwordProblem('1234567890')).toBe('common')
  expect(passwordProblem('aaaaaaaaaaaa')).toBe('common')
  expect(passwordProblem('Contaprova123')).toBe('common')
  expect(passwordProblem(PASS)).toBeNull()
})
