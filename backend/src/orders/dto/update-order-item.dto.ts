import { IsOptional, IsInt, Min, Max, IsString, MaxLength } from 'class-validator';

export class UpdateOrderItemDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  variant?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}
