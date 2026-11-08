import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  ValidateNested,
  Min,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PricingTierDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  fromMinutes: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  toMinutes: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  orderIndex?: number;
}

export class PricingPerkDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  afterMinutes: number;

  @IsString()
  @IsNotEmpty()
  description: string;
}

export class CreatePricingSchemeDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre del tarifario es obligatorio' })
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  allDayRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  drinksPerPerson?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  upsizePrice?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  tiers: PricingTierDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingPerkDto)
  perks?: PricingPerkDto[];
}
