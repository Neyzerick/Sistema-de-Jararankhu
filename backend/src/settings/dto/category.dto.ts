import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

export class SaveMenuCategoryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : value,
  )
  @IsString({ message: 'Ingresa un nombre válido para la categoría' })
  @IsNotEmpty({ message: 'El nombre de la categoría es obligatorio' })
  @MaxLength(80, { message: 'El nombre admite hasta 80 caracteres' })
  name: string;
}

export class ArchiveMenuCategoryDto {
  @IsInt({ message: 'Confirma cuántos productos se moverán' })
  @Min(0)
  expectedProductCount: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  destinationId?: string;
}
