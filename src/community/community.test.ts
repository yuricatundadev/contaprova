import { createCommunity, type CommunityGateway } from './community'

const gateway = (): CommunityGateway => ({
  ensureAccount: vi.fn(async () => {}), touch: vi.fn(async () => {}), forgetUse: vi.fn(async () => {}), getReview: vi.fn(async () => null), putReview: vi.fn(async () => {}),
  isAdmin: vi.fn(async () => false), stats: vi.fn(), erase: vi.fn(async () => {}),
})
beforeEach(() => localStorage.clear())

test('uso só é registrado com permissão, uma vez por dia', async () => {
  const g = gateway()
  const c = createCommunity(g)
  await c.registerUse('u', false, '2026-12-27')
  expect(g.touch).not.toHaveBeenCalled()
  await c.registerUse('u', true, '2026-12-27')
  await c.registerUse('u', true, '2026-12-27')
  await c.registerUse('u', true, '2026-12-28')
  expect(vi.mocked(g.touch).mock.calls).toEqual([['u', '2026-12-27'], ['u', '2026-12-28']])
})
test('falha no registro de uso não atrapalha e tenta de novo', async () => {
  const g = gateway()
  vi.mocked(g.touch).mockRejectedValueOnce(new Error('fora do ar'))
  const c = createCommunity(g)
  await expect(c.registerUse('u', true, '2026-12-27')).resolves.toBeUndefined()
  await c.registerUse('u', true, '2026-12-27')
  expect(g.touch).toHaveBeenCalledTimes(2)
})
test('sugestão é limitada a 1.000 caracteres', async () => {
  const g = gateway()
  await createCommunity(g).sendReview('u', 5, ` ${'x'.repeat(1200)} `)
  expect(vi.mocked(g.putReview).mock.calls[0]![2]).toHaveLength(1000)
})

test('sem permissão, apaga a data que já tinha sido registrada', async () => {
  const g = gateway()
  const c = createCommunity(g)
  await c.registerUse('u', true, '2026-12-27')
  await c.registerUse('outra', false, '2026-12-27')
  expect(g.forgetUse).not.toHaveBeenCalled()
  await c.registerUse('u', false, '2026-12-28')
  expect(g.forgetUse).toHaveBeenCalledWith('u')
})
