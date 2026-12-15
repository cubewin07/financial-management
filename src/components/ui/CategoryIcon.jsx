import { ShoppingBag, Coffee, Car, Film, Receipt, Heart, Book, CircleDollarSign } from 'lucide-react';

const pickIcon = (category) => {
  const normalized = category?.toLowerCase() || '';
  if (normalized.includes('grocer') || normalized.includes('food')) return Coffee;
  if (normalized.includes('transport') || normalized.includes('travel') || normalized.includes('car')) return Car;
  if (normalized.includes('entertain')) return Film;
  if (normalized.includes('shop')) return ShoppingBag;
  if (normalized.includes('bill') || normalized.includes('utilit')) return Receipt;
  if (normalized.includes('health')) return Heart;
  if (normalized.includes('educat')) return Book;
  return CircleDollarSign;
};

export default function CategoryIcon({ category, size = 18 }) {
  const Icon = pickIcon(category);
  return <Icon size={size} aria-hidden="true" />;
}
