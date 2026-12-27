import { createVault } from '../vault/vault'
import { clearShared, forgetInbox, receiveShared, setInboxKey, readShared } from './inbox'

const file = () => new File(['conteudo-aberto'], 'pix.pdf', { type: 'application/pdf' })
test('recebe com o cofre fechado e entrega depois, sem perder até confirmar', async () => {
  const { header, vault } = await createVault('ladeira azul 42', 1000)
  expect(await receiveShared([file()])).toBe(false)
  await setInboxKey(header)
  expect(await receiveShared([file()])).toBe(true)
  for (let i = 0; i < 2; i++) {
    const [item] = await readShared(vault)
    expect(item!.file.name).toBe('pix.pdf')
    expect(item!.file.type).toBe('application/pdf')
    expect(await item!.file.text()).toBe('conteudo-aberto')
  }
  await clearShared((await readShared(vault)).map((i) => i.id))
  expect(await readShared(vault)).toEqual([])
  await forgetInbox()
  expect(await receiveShared([file()])).toBe(false)
})
