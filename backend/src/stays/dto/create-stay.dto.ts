import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateStayDto {
  @IsString()
  @IsNotEmpty()
  tableId: string;

  @IsString()
  @IsNotEmpty()
  clientName: string;

  @IsInt()
  @Min(1)
  peopleCount: number;

  @IsString()
  @IsOptional()
  notes?: string;
}
