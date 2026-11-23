import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsEnum,
  Min,
  IsNotEmpty,
  IsInt,
  IsArray,
  ArrayUnique,
  Max,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FulfillmentDestination } from '@prisma/client';

export enum MenuSection {
  CORTESIA = 'CORTESIA',
  ADICIONAL = 'ADICIONAL',
  YAPA = 'YAPA',
}

export class ReorderCatalogDto {
  @IsEnum(MenuSection)
  section: MenuSection;

  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids: number[];

  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  previousIds: number[];
}

export class CreateMenuItemDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre del producto es obligatorio' })
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty({ message: 'Selecciona una categoría' })
  @MaxLength(80)
  category: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El precio admite hasta dos decimales' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  @Max(99999999.99)
  price?: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isComplimentary?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isAdditional?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isYapa?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(FulfillmentDestination)
  destination?: FulfillmentDestination;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isAvailable?: boolean;
}

export class UpdateMenuItemDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'El nombre no puede estar vacío' })
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'Selecciona una categoría' })
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El precio admite hasta dos decimales' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  @Max(99999999.99)
  price?: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isComplimentary?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isAdditional?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isYapa?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(FulfillmentDestination)
  destination?: FulfillmentDestination;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isAvailable?: boolean;
}
