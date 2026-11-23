import { describe, expect, it, vi } from 'vitest';
import { SettingsService } from './settings.service.js';

describe('SettingsService - menú público', () => {
  it('publica únicamente productos disponibles de categorías activas y omite campos internos', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        name: 'Capuchino',
        description: 'Con espuma de leche',
        imageUrl: '/img/menu/capuchino.jpeg',
        price: { toString: () => '18.50' },
        menuCategory: { name: 'Cafés' },
      },
      {
        name: 'Té de cortesía',
        description: null,
        imageUrl: null,
        price: null,
        menuCategory: { name: 'Cafés' },
      },
    ]);
    const service = new SettingsService(
      { menuItem: { findMany } } as any,
      {} as any,
      {} as any,
    );

    await expect(service.getPublicMenu()).resolves.toEqual({
      categories: [{
        name: 'Cafés',
        products: [
          {
            name: 'Capuchino',
            description: 'Con espuma de leche',
            imageUrl: '/img/menu/capuchino.jpeg',
            price: 18.5,
          },
          {
            name: 'Té de cortesía',
            description: null,
            imageUrl: null,
            price: null,
          },
        ],
      }],
    });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        isArchived: false,
        isAvailable: true,
        isAdditional: true,
        menuCategory: { isArchived: false },
      },
    }));
  });
});
