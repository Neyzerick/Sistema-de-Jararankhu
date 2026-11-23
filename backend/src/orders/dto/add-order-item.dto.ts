import { IsOptional, IsInt, Min, Max, IsString, MaxLength, IsBoolean } from 'class-validator';

export class AddOrderItemDto {
  @IsInt()
  menuItemId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  quantity?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  upsizeQuantity?: number = 0;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;

  @IsOptional()
  isComplimentary?: boolean;

  @IsOptional()
  @IsBoolean()
  yapa?: boolean;
}
