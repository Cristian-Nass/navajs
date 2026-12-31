// Pretend products. In a real app, getProduct would use fetch().
export const products = [
  { id: '1', name: 'Book', price: 120 },
  { id: '2', name: 'Lamp', price: 340 },
  { id: '3', name: 'Chair', price: 990 }
];

export async function getProduct(id) {
  await new Promise(done => setTimeout(done, 300));
  const product = products.find(p => p.id === id);
  if (!product) throw new Error(`There is no product ${id}.`);
  return product;
}
