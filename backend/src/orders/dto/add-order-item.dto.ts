import { IsString, IsOptional, IsInt, Min, Max, MaxLength } from 'class-validator';

export class AddOrderItemDto {
  @IsString()
  menuItemId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  quantity?: number = 1;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  variant?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;

  @IsOptional()
  isComplimentary?: boolean;
}
