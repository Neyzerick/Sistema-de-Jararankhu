import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateTableDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  number?: number;

  @IsString()
  @IsOptional()
  name?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  capacity?: number;
}
